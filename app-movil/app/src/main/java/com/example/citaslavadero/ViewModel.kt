package com.example.citaslavadero

import android.app.Application
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.util.Log
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.LiveData
import androidx.lifecycle.MutableLiveData
import androidx.lifecycle.asLiveData
import androidx.lifecycle.viewModelScope
import com.example.citaslavadero.database.Cita
import com.example.citaslavadero.repository.CitaRepository
import com.example.citaslavadero.repository.OpcionLavado
import com.example.citaslavadero.repository.Resultado
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import java.time.LocalDate

/** Estado de las horas libres del día elegido. */
sealed class EstadoHoras {
    object SinFecha : EstadoHoras()
    object Cargando : EstadoHoras()
    data class Disponibles(val horas: List<String>) : EstadoHoras()
    object SinHuecos : EstadoHoras()
    data class Error(val mensaje: String) : EstadoHoras()
}

/** Estado del envío de la reserva. */
sealed class EstadoReserva {
    object Inactivo : EstadoReserva()
    object Enviando : EstadoReserva()
    data class Reservada(val cita: Cita, val opcion: OpcionLavado?) : EstadoReserva()
    /** [codigo]: 409 = la hora ya está ocupada; 429 = demasiados intentos. */
    data class Fallida(val mensaje: String, val sinConexion: Boolean, val codigo: Int? = null) : EstadoReserva()
}

/** Datos del cliente para rellenar el formulario. */
data class DatosCliente(
    val nombre: String,
    val telefono: String,
    val email: String,
    val modelo: String,
    /** false = solo rellena los campos vacíos (al abrir); true = sustituye (al «Reservar otra igual»). */
    val sobrescribir: Boolean
)

/**
 * ViewModel compartido por las dos pantallas (se crea con la actividad).
 * Guarda la selección del formulario para que sobreviva a giros de pantalla.
 */
class CitaViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = CitaRepository(application)

    val citas: LiveData<List<Cita>> = repository.obtenerTodasLasCitas().asLiveData()

    private val _tiposLavado = MutableLiveData<List<OpcionLavado>>(emptyList())
    val tiposLavado: LiveData<List<OpcionLavado>> = _tiposLavado

    /** true si el catálogo es el de la app porque el del lavadero no respondió. */
    private val _catalogoLocal = MutableLiveData(false)
    val catalogoLocal: LiveData<Boolean> = _catalogoLocal

    private val _diasCerrados = MutableLiveData<Set<String>>(emptySet())
    val diasCerrados: LiveData<Set<String>> = _diasCerrados

    // Selección del formulario
    private val _tipoSeleccionado = MutableLiveData<OpcionLavado?>(null)
    val tipoSeleccionado: LiveData<OpcionLavado?> = _tipoSeleccionado

    private val _fecha = MutableLiveData<LocalDate?>(null)
    val fecha: LiveData<LocalDate?> = _fecha

    private val _hora = MutableLiveData<String?>(null)
    val hora: LiveData<String?> = _hora

    private val _estadoHoras = MutableLiveData<EstadoHoras>(EstadoHoras.SinFecha)
    val estadoHoras: LiveData<EstadoHoras> = _estadoHoras

    private val _estadoReserva = MutableLiveData<EstadoReserva>(EstadoReserva.Inactivo)
    val estadoReserva: LiveData<EstadoReserva> = _estadoReserva

    private val _hayConexion = MutableLiveData(repository.hayConexion())
    val hayConexion: LiveData<Boolean> = _hayConexion

    /** Evento: datos para rellenar el formulario. La pantalla llama a [rellenoAplicado] al usarlos. */
    private val _rellenar = MutableLiveData<DatosCliente?>(null)
    val rellenar: LiveData<DatosCliente?> = _rellenar

    /** true mientras se pregunta al lavadero por el estado de las citas. */
    private val _sincronizando = MutableLiveData(false)
    val sincronizando: LiveData<Boolean> = _sincronizando

    /** Evento: aviso de que no se pudo comprobar el estado (solo al recargar a mano). */
    private val _avisoEstado = MutableLiveData<String?>(null)
    val avisoEstado: LiveData<String?> = _avisoEstado

    private var ultimaSincronizacion = 0L

    /** La cita tal como estaba antes de anotar el Bizum desde la confirmación (para deshacer). */
    private var antesDeAnotarBizum: Cita? = null

    /** Tipo de lavado pendiente de elegir cuando llegue el catálogo (tras «Reservar otra igual»). */
    private var tipoPendiente: String? = null

    private var trabajoHoras: Job? = null

    /** Quita el aviso «Sin conexión» en cuanto vuelve la red, sin esperar a otra petición. */
    private val conectividad = application.getSystemService(ConnectivityManager::class.java)
    private val vigilanteRed = object : ConnectivityManager.NetworkCallback() {
        override fun onCapabilitiesChanged(network: Network, capacidades: NetworkCapabilities) {
            if (capacidades.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) {
                viewModelScope.launch { alVolverLaRed() }
            }
        }

        override fun onLost(network: Network) {
            viewModelScope.launch { _hayConexion.value = repository.hayConexion() }
        }
    }

    init {
        cargarCatalogos()
        viewModelScope.launch {
            repository.ultimaCita()?.let {
                _rellenar.value = DatosCliente(it.nombreCliente, it.telefono, it.email, it.modeloCoche, sobrescribir = false)
            }
        }
        try {
            conectividad?.registerDefaultNetworkCallback(vigilanteRed)
        } catch (e: RuntimeException) {
            Log.w("CitaViewModel", "No se pudo vigilar la red", e)
        }
    }

    override fun onCleared() {
        try {
            conectividad?.unregisterNetworkCallback(vigilanteRed)
        } catch (e: RuntimeException) {
            Log.w("CitaViewModel", "No se pudo dejar de vigilar la red", e)
        }
    }

    private fun alVolverLaRed() {
        if (_hayConexion.value == true) return
        _hayConexion.value = true
        if (_catalogoLocal.value == true || _tiposLavado.value.isNullOrEmpty()) cargarCatalogos()
        if (_estadoHoras.value is EstadoHoras.Error) cargarHoras()
        sincronizarCitas()
    }

    /**
     * Pregunta al lavadero el estado real de las citas próximas.
     * Sin [manual], como mucho una vez por minuto y sin avisar si falla.
     */
    fun sincronizarCitas(manual: Boolean = false) {
        val ahora = System.currentTimeMillis()
        if (_sincronizando.value == true) return
        if (!manual && ahora - ultimaSincronizacion < INTERVALO_SINCRONIZACION_MS) return
        ultimaSincronizacion = ahora
        _sincronizando.value = true
        viewModelScope.launch {
            val r = repository.sincronizarEstados()
            _sincronizando.value = false
            if (r is Resultado.Error) {
                if (r.sinConexion) _hayConexion.value = false
                if (manual) _avisoEstado.value = r.mensaje
            }
        }
    }

    fun avisoEstadoMostrado() {
        _avisoEstado.value = null
    }

    fun cargarCatalogos() {
        _hayConexion.value = repository.hayConexion()
        viewModelScope.launch {
            val catalogo = repository.tiposLavado()
            _tiposLavado.value = catalogo.opciones
            _catalogoLocal.value = catalogo.local
            // Mantener la elección con los datos (precio) del catálogo nuevo.
            val valor = tipoPendiente ?: _tipoSeleccionado.value?.valor
            if (valor != null) {
                catalogo.opciones.firstOrNull { it.valor == valor }?.let { _tipoSeleccionado.value = it }
                tipoPendiente = null
            }
        }
        viewModelScope.launch {
            val hoy = LocalDate.now()
            _diasCerrados.value = repository.diasCerrados(hoy.toString(), hoy.plusDays(DIAS_MAXIMOS).toString())
        }
    }

    fun elegirTipo(opcion: OpcionLavado) {
        _tipoSeleccionado.value = opcion
    }

    fun elegirFecha(fecha: LocalDate) {
        if (fecha == _fecha.value) return
        _fecha.value = fecha
        _hora.value = null
        cargarHoras()
    }

    fun elegirHora(hora: String) {
        _hora.value = hora
    }

    /** Pide al servidor las horas libres del día elegido. */
    fun cargarHoras() {
        val fecha = _fecha.value ?: return
        trabajoHoras?.cancel()
        _estadoHoras.value = EstadoHoras.Cargando
        trabajoHoras = viewModelScope.launch {
            _estadoHoras.value = when (val r = repository.horasLibres(fecha.toString())) {
                is Resultado.Ok -> if (r.valor.isEmpty()) EstadoHoras.SinHuecos else EstadoHoras.Disponibles(r.valor)
                is Resultado.Error -> {
                    if (r.sinConexion) _hayConexion.value = false
                    EstadoHoras.Error(r.mensaje)
                }
            }
            // Si la hora elegida ya no está libre, quitarla.
            val horas = (_estadoHoras.value as? EstadoHoras.Disponibles)?.horas.orEmpty()
            if (_hora.value != null && _hora.value !in horas) _hora.value = null
        }
    }

    fun reservar(nombre: String, telefono: String, email: String, modelo: String) {
        val fecha = _fecha.value ?: return
        val hora = _hora.value ?: return
        val tipo = _tipoSeleccionado.value ?: return
        if (_estadoReserva.value is EstadoReserva.Enviando) return

        _estadoReserva.value = EstadoReserva.Enviando
        viewModelScope.launch {
            val cita = Cita(
                fecha = fecha.toString(),
                hora = hora,
                nombreCliente = nombre,
                email = email,
                modeloCoche = modelo,
                telefono = telefono,
                tipoLavado = tipo.valor
            )
            _estadoReserva.value = when (val r = repository.reservar(cita)) {
                is Resultado.Ok -> {
                    _hayConexion.value = true
                    EstadoReserva.Reservada(r.valor, tipo)
                }
                is Resultado.Error -> {
                    if (r.sinConexion) _hayConexion.value = false
                    if (r.codigo == 409) _hora.value = null // esa hora ya no está libre
                    EstadoReserva.Fallida(r.mensaje, r.sinConexion, r.codigo)
                }
            }
            // Si la hora se ha ocupado mientras tanto, refrescar la lista de horas.
            if (_estadoReserva.value is EstadoReserva.Fallida) cargarHoras()
        }
    }

    /** La pantalla ya ha mostrado el resultado. */
    fun resultadoMostrado() {
        _estadoReserva.value = EstadoReserva.Inactivo
    }

    /** Tras reservar: vaciar la elección (lavado, día y hora). Los datos del cliente se quedan. */
    fun limpiarSeleccion() {
        _tipoSeleccionado.value = null
        _fecha.value = null
        _hora.value = null
        _estadoHoras.value = EstadoHoras.SinFecha
    }

    fun rellenoAplicado() {
        _rellenar.value = null
    }

    /** «Reservar otra igual»: mismos datos, coche y lavado; día y hora por elegir. */
    fun repetir(cita: Cita) {
        val opcion = _tiposLavado.value?.firstOrNull { it.valor == cita.tipoLavado }
        if (opcion != null) _tipoSeleccionado.value = opcion else tipoPendiente = cita.tipoLavado
        _rellenar.value = DatosCliente(cita.nombreCliente, cita.telefono, cita.email, cita.modeloCoche, sobrescribir = true)
    }

    fun nombreLavado(valor: String): String =
        _tiposLavado.value?.firstOrNull { it.valor == valor }?.nombre
            ?: valor.replace('_', ' ').lowercase().replaceFirstChar { it.uppercase() }

    fun precioLavado(valor: String): Double? = _tiposLavado.value?.firstOrNull { it.valor == valor }?.precio

    fun quitarDeLista(cita: Cita) {
        viewModelScope.launch { repository.quitarDeLista(cita) }
    }

    /** Vuelve a guardar la cita tal como estaba (deshacer «quitar» o «Bizum enviado»). */
    fun restaurarEnLista(cita: Cita) {
        viewModelScope.launch { repository.restaurarEnLista(cita) }
    }

    fun marcarPagoEnviado(cita: Cita) {
        viewModelScope.launch { repository.marcarPagoEnviado(cita) }
    }

    /** «Ya he hecho el Bizum» desde la confirmación, que solo conoce el id local. */
    fun marcarPagoEnviado(id: Int) {
        viewModelScope.launch {
            val cita = repository.citaPorId(id) ?: return@launch
            antesDeAnotarBizum = cita
            repository.marcarPagoEnviado(cita)
        }
    }

    fun deshacerPagoAnotado() {
        val cita = antesDeAnotarBizum ?: return
        antesDeAnotarBizum = null
        restaurarEnLista(cita)
    }

    companion object {
        /** El servidor admite reservas con hasta 60 días de antelación. */
        const val DIAS_MAXIMOS = 60L

        private const val INTERVALO_SINCRONIZACION_MS = 60_000L
    }
}
