package com.example.citaslavadero.repository

import android.content.Context
import android.util.Log
import com.example.citaslavadero.R
import com.example.citaslavadero.api.RetrofitClient
import com.example.citaslavadero.api.toCitaRemota
import com.example.citaslavadero.database.BaseDeDatosCitas
import com.example.citaslavadero.database.Cita
import com.example.citaslavadero.database.EstadosCita
import com.example.citaslavadero.database.TipoLavado
import com.example.citaslavadero.util.NetworkUtils
import com.google.gson.JsonElement
import com.google.gson.JsonParser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.withContext
import java.io.IOException
import java.time.LocalDate

/** Resultado de una operación con el servidor, con un mensaje listo para mostrar. */
sealed class Resultado<out T> {
    data class Ok<T>(val valor: T) : Resultado<T>()
    data class Error(
        val mensaje: String,
        val sinConexion: Boolean = false,
        /** Código HTTP, si el servidor respondió (409 = hora ya ocupada). */
        val codigo: Int? = null
    ) : Resultado<Nothing>()
}

/** Tipo de lavado tal como se muestra y se envía. [descripcion]: qué incluye, en una línea. */
data class OpcionLavado(val valor: String, val nombre: String, val precio: Double, val descripcion: String? = null)

/** Catálogo de lavados. [local] = no se pudo descargar y se usa el de la app (precios sin confirmar). */
data class Catalogo(val opciones: List<OpcionLavado>, val local: Boolean)

/**
 * Fuente de datos de la app de clientes.
 *
 * - Reservar SIEMPRE pasa por el servidor: si no responde, la cita no se guarda
 *   (antes se guardaba solo en el móvil y se decía «éxito» aunque el lavadero no la recibiera).
 * - «Mis citas» son las reservadas desde este móvil y aceptadas por el servidor.
 */
class CitaRepository(private val context: Context) {

    private val citaDao = BaseDeDatosCitas.obtenerBaseDeDatos(context).citaDao()
    private val api get() = RetrofitClient.apiService
    private val TAG = "CitaRepository"

    fun obtenerTodasLasCitas(): Flow<List<Cita>> = citaDao.obtenerTodasLasCitas()

    fun hayConexion(): Boolean = NetworkUtils.isNetworkAvailable(context)

    /** Envía la cita al servidor y, solo si la acepta, la guarda en «Mis citas». */
    suspend fun reservar(cita: Cita): Resultado<Cita> = withContext(Dispatchers.IO) {
        if (!hayConexion()) {
            return@withContext Resultado.Error(context.getString(R.string.sin_conexion_reservar), sinConexion = true)
        }
        try {
            val response = api.crearCita(cita.toCitaRemota())
            val cuerpo = response.body()
            when {
                response.isSuccessful && cuerpo != null -> {
                    val ahora = System.currentTimeMillis()
                    val guardada = cita.copy(
                        remoteId = cuerpo.id,
                        publicId = cuerpo.publicId,
                        creadaEn = ahora,
                        // Recién creada en el servidor: este estado sí es el real.
                        comprobadaEn = ahora,
                        // Gson puede dejar null en campos no nulos de Kotlin si el JSON no los trae.
                        estado = (cuerpo.estado as String?)?.takeIf { it.isNotBlank() } ?: cita.estado
                    )
                    val id = citaDao.insertarCita(guardada)
                    Resultado.Ok(guardada.copy(id = id.toInt()))
                }
                response.code() == 409 ->
                    Resultado.Error(context.getString(R.string.error_hora_ocupada), codigo = 409)
                response.code() == 429 ->
                    Resultado.Error(context.getString(R.string.error_demasiados_intentos), codigo = 429)
                response.code() in 400..499 -> {
                    val detalle = mensajeDeError(response.errorBody()?.string())
                    Resultado.Error(
                        if (detalle != null) context.getString(R.string.error_datos, detalle)
                        else context.getString(R.string.error_no_enviada)
                    )
                }
                else -> {
                    Log.e(TAG, "Error del servidor al reservar: ${response.code()}")
                    Resultado.Error(errorServidor())
                }
            }
        } catch (e: IOException) {
            Log.e(TAG, "Sin conexión al reservar", e)
            Resultado.Error(context.getString(R.string.error_no_enviada), sinConexion = true)
        } catch (e: Exception) {
            Log.e(TAG, "Error inesperado al reservar", e)
            Resultado.Error(context.getString(R.string.error_no_enviada))
        }
    }

    /** Horas libres de un día (fecha ISO). Distingue «no hay huecos» de «no se pudo consultar». */
    suspend fun horasLibres(fechaIso: String): Resultado<List<String>> = withContext(Dispatchers.IO) {
        if (!hayConexion()) {
            return@withContext Resultado.Error(context.getString(R.string.error_hora_no_cargada), sinConexion = true)
        }
        try {
            val response = api.obtenerHorariosDisponibles(fechaIso)
            val horas = response.body()
            if (response.isSuccessful && horas != null) Resultado.Ok(horas)
            else Resultado.Error(context.getString(R.string.error_hora_no_cargada))
        } catch (e: Exception) {
            Log.e(TAG, "Error obteniendo horas libres", e)
            Resultado.Error(context.getString(R.string.error_hora_no_cargada), sinConexion = e is IOException)
        }
    }

    /** Catálogo de lavados con precio; si el servidor no responde, usa el catálogo de la app. */
    suspend fun tiposLavado(): Catalogo = withContext(Dispatchers.IO) {
        try {
            val response = api.obtenerTiposLavado()
            val tipos = response.body()
            if (response.isSuccessful && !tipos.isNullOrEmpty()) {
                return@withContext Catalogo(
                    tipos.map { OpcionLavado(it.valor, it.descripcion, it.precio, descripcionLavado(it.valor)) },
                    local = false
                )
            }
        } catch (e: Exception) {
            Log.w(TAG, "Catálogo de lavados no disponible, uso el local", e)
        }
        Catalogo(TipoLavado.values().map { OpcionLavado(it.name, it.titulo, it.precio, descripcionLavado(it.name)) }, local = true)
    }

    /** Qué incluye cada servicio (mismos textos que la web). */
    private fun descripcionLavado(valor: String): String? {
        val id = when {
            valor.startsWith("LAVADO_COMPLETO") -> R.string.desc_lavado_completo
            valor.startsWith("LAVADO_EXTERIOR") -> R.string.desc_lavado_exterior
            valor.startsWith("LAVADO_INTERIOR") -> R.string.desc_lavado_interior
            valor == "TRATAMIENTO_OZONO" -> R.string.desc_ozono
            valor == "ENCERADO" -> R.string.desc_encerado
            valor.startsWith("TAPICERIA") -> R.string.desc_tapiceria
            else -> return null
        }
        return context.getString(id)
    }

    /**
     * Pregunta al servidor el estado real de las citas próximas y lo guarda.
     * Devuelve Ok(número de citas comprobadas) o Error si no hubo forma de preguntar.
     * Una cita que el servidor no encuentra (o un servidor sin este servicio) se deja como está.
     */
    suspend fun sincronizarEstados(): Resultado<Int> = withContext(Dispatchers.IO) {
        if (!hayConexion()) {
            return@withContext Resultado.Error(context.getString(R.string.estado_sin_comprobar), sinConexion = true)
        }
        val citas = citaDao.consultables(LocalDate.now().toString())
        var comprobadas = 0
        var fallos = 0
        for (cita in citas) {
            try {
                val response = api.obtenerEstadoCita(cita.publicId ?: continue)
                val cuerpo = response.body()
                if (!response.isSuccessful || cuerpo == null) {
                    if (response.code() >= 500) fallos++
                    continue
                }
                val estadoServidor = cuerpo.estado?.takeIf { it.isNotBlank() } ?: continue
                val pagado = cuerpo.pagoAdelantado == true
                // «Bizum anotado» se mantiene mientras el lavadero no lo registre.
                val estado = if (estadoServidor == EstadosCita.PENDIENTE && !pagado && cita.estado == EstadosCita.PAGO_ENVIADO) {
                    EstadosCita.PAGO_ENVIADO
                } else {
                    estadoServidor
                }
                citaDao.insertarCita(
                    cita.copy(estado = estado, pagoRecibido = pagado, comprobadaEn = System.currentTimeMillis())
                )
                comprobadas++
            } catch (e: IOException) {
                Log.w(TAG, "Sin conexión al comprobar el estado", e)
                return@withContext Resultado.Error(context.getString(R.string.estado_sin_comprobar), sinConexion = true)
            } catch (e: Exception) {
                Log.w(TAG, "No se pudo comprobar el estado de una cita", e)
                fallos++
            }
        }
        if (comprobadas == 0 && fallos > 0) Resultado.Error(context.getString(R.string.estado_sin_comprobar))
        else Resultado.Ok(comprobadas)
    }

    suspend fun citaPorId(id: Int): Cita? = withContext(Dispatchers.IO) { citaDao.porId(id) }

    /** Días cerrados (ISO). Si falla, devuelve vacío: el servidor no ofrecerá horas ese día. */
    suspend fun diasCerrados(inicioIso: String, finIso: String): Set<String> = withContext(Dispatchers.IO) {
        try {
            val response = api.obtenerDiasCerrados(inicioIso, finIso)
            response.body()?.toSet().takeIf { response.isSuccessful } ?: emptySet()
        } catch (e: Exception) {
            Log.w(TAG, "No se pudieron cargar los días cerrados", e)
            emptySet()
        }
    }

    /** Quita la cita de «Mis citas» en este móvil. No la cancela en el lavadero. */
    suspend fun quitarDeLista(cita: Cita) = withContext(Dispatchers.IO) { citaDao.eliminarCita(cita) }

    suspend fun restaurarEnLista(cita: Cita) {
        withContext(Dispatchers.IO) { citaDao.insertarCita(cita) }
    }

    /** Última reserva de este móvil, o null si aún no hay ninguna. */
    suspend fun ultimaCita(): Cita? = withContext(Dispatchers.IO) { citaDao.ultimaCita() }

    /** Anota solo en este móvil que el cliente ya hizo el Bizum. */
    suspend fun marcarPagoEnviado(cita: Cita) {
        withContext(Dispatchers.IO) { citaDao.insertarCita(cita.copy(estado = EstadosCita.PAGO_ENVIADO)) }
    }

    private fun errorServidor() =
        context.getString(R.string.error_servidor, context.getString(R.string.telefono_lavadero_visible))

    /**
     * Extrae un mensaje legible del cuerpo de error del servidor:
     * {"error": "..."} o {"mensaje": "campo: texto; ..."}.
     */
    private fun mensajeDeError(cuerpo: String?): String? {
        if (cuerpo.isNullOrBlank()) return null
        return try {
            val json = JsonParser.parseString(cuerpo).asJsonObject
            val texto = sequenceOf("error", "mensaje", "message")
                .mapNotNull { clave -> json.get(clave)?.takeIf(JsonElement::isJsonPrimitive)?.asString }
                .firstOrNull()
                ?: return null
            // Validaciones del servidor: "telefono: El teléfono debe…; nombre: …" → primer mensaje sin el campo
            texto.split(";").first().substringAfter(": ").trim().ifBlank { null }
        } catch (e: Exception) {
            null
        }
    }
}
