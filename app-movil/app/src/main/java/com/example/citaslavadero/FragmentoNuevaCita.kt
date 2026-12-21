package com.example.citaslavadero

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.text.style.UnderlineSpan
import android.util.Patterns
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import androidx.core.view.ViewCompat
import androidx.core.view.accessibility.AccessibilityNodeInfoCompat.AccessibilityActionCompat
import androidx.core.view.children
import androidx.core.view.isVisible
import androidx.core.widget.doAfterTextChanged
import androidx.fragment.app.Fragment
import androidx.fragment.app.activityViewModels
import com.example.citaslavadero.databinding.FragmentNuevaCitaBinding
import com.example.citaslavadero.databinding.ItemHoraBinding
import com.example.citaslavadero.repository.OpcionLavado
import com.example.citaslavadero.util.AnchoMaximo
import com.example.citaslavadero.util.Formatos
import com.example.citaslavadero.util.ValidadorDias
import com.google.android.material.chip.Chip
import com.google.android.material.chip.ChipGroup
import com.google.android.material.color.MaterialColors
import com.google.android.material.datepicker.CalendarConstraints
import com.google.android.material.datepicker.MaterialDatePicker
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.textfield.TextInputLayout
import java.time.LocalDate

class FragmentoNuevaCita : Fragment() {

    private var _binding: FragmentNuevaCitaBinding? = null
    private val binding get() = _binding!!
    private val viewModel: CitaViewModel by activityViewModels()

    private var opciones: List<OpcionLavado> = emptyList()

    /** Error de validación de «Hora» (al pulsar Reservar sin elegirla). */
    private var errorHora: String? = null

    /** Evita que repintar las horas cuente como si el cliente hubiera tocado una. */
    private var pintandoHoras = false

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = FragmentNuevaCitaBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        AnchoMaximo.aplicar(binding.scroll, binding.contenido)
        configurarPrivacidad()
        configurarCampos()
        configurarFechaYHora()
        observar()
        // Si el calendario estaba abierto al girar la pantalla, volver a conectar su respuesta.
        @Suppress("UNCHECKED_CAST")
        (childFragmentManager.findFragmentByTag(TAG_CALENDARIO) as? MaterialDatePicker<Long>)?.let(::conectarCalendario)

        childFragmentManager.setFragmentResultListener(HojaCita.CLAVE_RESULTADO, viewLifecycleOwner) { _, resultado ->
            val actividad = activity as? MainActivity ?: return@setFragmentResultListener
            when (resultado.getString(HojaCita.RES_ACCION)) {
                HojaCita.ACCION_VER_MIS_CITAS -> actividad.irAMisCitas()
                // «Ya he hecho el Bizum» desde la confirmación.
                HojaCita.ACCION_BIZUM_HECHO -> {
                    viewModel.marcarPagoEnviado(resultado.getInt(HojaCita.RES_CITA_ID))
                    actividad.aviso(R.string.bizum_marcado)
                        .setAction(R.string.boton_deshacer) { viewModel.deshacerPagoAnotado() }
                        .show()
                }
            }
        }
    }

    // ── Configuración ─────────────────────────────────────────────

    /** Toda la fila abre la política (no solo las palabras del enlace): objetivo táctil de 48 dp. */
    private fun configurarPrivacidad() {
        val aviso = getString(R.string.aviso_privacidad)
        val enlace = getString(R.string.enlace_privacidad)
        val colorEnlace = MaterialColors.getColor(binding.textoPrivacidad, androidx.appcompat.R.attr.colorPrimary)
        val texto = SpannableStringBuilder("$aviso ").apply {
            val inicio = length
            append(enlace)
            setSpan(UnderlineSpan(), inicio, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            setSpan(ForegroundColorSpan(colorEnlace), inicio, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        }
        binding.textoPrivacidad.text = texto
        binding.textoPrivacidad.setOnClickListener { abrir(getString(R.string.url_privacidad), Intent.ACTION_VIEW) }
        ViewCompat.replaceAccessibilityAction(
            binding.textoPrivacidad,
            AccessibilityActionCompat.ACTION_CLICK,
            getString(R.string.accion_abrir_privacidad),
            null
        )
    }

    private fun configurarCampos() = with(binding) {
        // Al escribir, se borra el error de ese campo.
        listOf(
            editModeloCoche to campoModelo,
            editNombreCliente to campoNombre,
            editTelefono to campoTelefono,
            editEmail to campoEmail
        ).forEach { (edit, campo) -> edit.doAfterTextChanged { campo.error = null } }

        // Tras escribir el coche, «Siguiente» abre la lista de lavados.
        editModeloCoche.setOnEditorActionListener { v, accion, _ ->
            if (accion == EditorInfo.IME_ACTION_NEXT) {
                v.clearFocus()
                spinnerTipoLavado.showDropDown()
                true
            } else false
        }

        spinnerTipoLavado.setOnItemClickListener { _, _, posicion, _ ->
            opciones.getOrNull(posicion)?.let {
                viewModel.elegirTipo(it)
                campoTipoLavado.error = null
            }
        }

        botonGuardar.setOnClickListener { enviar() }
    }

    private fun configurarFechaYHora() = with(binding) {
        editFecha.setOnClickListener { abrirCalendario() }
        campoFecha.setEndIconOnClickListener { abrirCalendario() }
        botonReintentarHoras.setOnClickListener { viewModel.cargarHoras() }
        // Dos tramos, una sola hora: elegir en uno quita la elección del otro (lo hace pintarHoras).
        gruposHoras().forEach { grupo ->
            grupo.setOnCheckedStateChangeListener { g, ids ->
                if (pintandoHoras) return@setOnCheckedStateChangeListener
                val hora = ids.firstOrNull()?.let { g.findViewById<Chip>(it)?.tag as? String }
                if (hora == null) {
                    // Tocar la hora ya elegida no la quita: volver a marcarla.
                    pintarHoras()
                    return@setOnCheckedStateChangeListener
                }
                errorHora = null
                viewModel.elegirHora(hora)
            }
        }
    }

    // ── Observadores ──────────────────────────────────────────────

    private fun observar() {
        viewModel.hayConexion.observe(viewLifecycleOwner) { binding.avisoSinConexion.isVisible = !it }

        viewModel.tiposLavado.observe(viewLifecycleOwner) { tipos ->
            opciones = tipos
            binding.spinnerTipoLavado.setAdapter(AdaptadorLavados(requireContext(), tipos))
            mostrarTipo(viewModel.tipoSeleccionado.value)
        }

        viewModel.tipoSeleccionado.observe(viewLifecycleOwner) {
            mostrarTipo(it)
            if (it != null) binding.campoTipoLavado.error = null
            pintarResumen()
        }
        viewModel.catalogoLocal.observe(viewLifecycleOwner) { pintarResumen() }

        viewModel.fecha.observe(viewLifecycleOwner) { fecha ->
            binding.editFecha.setText(fecha?.let(Formatos::fechaLargaMayuscula).orEmpty())
            if (fecha != null) binding.campoFecha.error = null
            pintarResumen()
        }

        viewModel.hora.observe(viewLifecycleOwner) {
            pintarHoras()
            pintarResumen()
        }
        viewModel.estadoHoras.observe(viewLifecycleOwner) { pintarHoras() }

        viewModel.rellenar.observe(viewLifecycleOwner) { datos ->
            if (datos != null) {
                rellenar(datos)
                viewModel.rellenoAplicado()
            }
        }

        viewModel.estadoReserva.observe(viewLifecycleOwner) { estado ->
            val enviando = estado is EstadoReserva.Enviando
            binding.botonGuardar.isEnabled = !enviando
            binding.botonGuardar.setText(if (enviando) R.string.boton_reservando else R.string.boton_reservar)
            bloquearFormulario(enviando)
            when (estado) {
                is EstadoReserva.Reservada -> mostrarExito(estado)
                is EstadoReserva.Fallida -> mostrarFallo(estado)
                else -> Unit
            }
        }
    }

    private fun mostrarTipo(opcion: OpcionLavado?) {
        val texto = opcion?.let { AdaptadorLavados.etiqueta(requireContext(), it) }.orEmpty()
        binding.spinnerTipoLavado.setText(texto, false)
    }

    /** Mientras se envía la reserva no se puede cambiar nada: lo que se ve es lo que se reserva. */
    private fun bloquearFormulario(bloquear: Boolean) = with(binding) {
        listOf(campoFecha, campoModelo, campoTipoLavado, campoNombre, campoTelefono, campoEmail)
            .forEach { it.isEnabled = !bloquear }
        gruposHoras().forEach { grupo -> grupo.children.forEach { it.isEnabled = !bloquear } }
    }

    /** Resumen sobre el botón: cuándo, el lavado elegido y lo que se pagará por Bizum (y hasta cuándo). */
    private fun pintarResumen() = with(binding) {
        val opcion = viewModel.tipoSeleccionado.value
        val fecha = viewModel.fecha.value
        val hora = viewModel.hora.value
        textoResumenCuando.isVisible = fecha != null && hora != null
        if (fecha != null && hora != null) {
            textoResumenCuando.text = getString(R.string.cita_cuando, Formatos.fechaLargaMayuscula(fecha), hora)
        }
        textoResumenServicio.isVisible = opcion != null
        if (opcion != null) {
            textoResumenServicio.text = AdaptadorLavados.etiqueta(requireContext(), opcion)
            val deposito = Formatos.precio(opcion.precio / 2)
            // Si la cita es dentro de menos de 24 horas, el Bizum tiene que llegar antes de ella.
            val antesDeLaCita = fecha != null && hora != null && Formatos.citaAntesDelPlazo(fecha, hora)
            textoResumenPago.text = getString(
                if (antesDeLaCita) R.string.resumen_deposito_antes_cita else R.string.resumen_deposito,
                deposito
            )
        } else {
            textoResumenPago.setText(R.string.resumen_sin_tipo)
        }
        textoResumenAviso.isVisible = viewModel.catalogoLocal.value == true
    }

    private fun gruposHoras(): List<ChipGroup> = listOf(binding.grupoHorasManana, binding.grupoHorasMediodia)

    /** Pone en [grupo] un chip por hora (solo si la lista ha cambiado) y marca la elegida, si está. */
    private fun rellenarGrupo(grupo: ChipGroup, horas: List<String>, seleccion: String?) {
        if (grupo.tag != horas) {
            grupo.removeAllViews()
            horas.forEach { hora ->
                grupo.addView(ItemHoraBinding.inflate(layoutInflater, grupo, false).root.apply {
                    id = View.generateViewId()
                    text = hora
                    tag = hora
                })
            }
            grupo.tag = horas
        }
        val elegido = grupo.children.firstOrNull { it.tag == seleccion }
        if (elegido != null) grupo.check(elegido.id) else grupo.clearCheck()
        grupo.isVisible = horas.isNotEmpty()
    }

    /** Horas libres como chips en dos tramos, y bajo ellas el estado (buscando, cuántas quedan, error…). */
    private fun pintarHoras() = with(binding) {
        val estado = viewModel.estadoHoras.value
        val seleccion = viewModel.hora.value
        val horas = (estado as? EstadoHoras.Disponibles)?.horas.orEmpty()
        val (manana, mediodia) = horas.partition { (it.substringBefore(':').toIntOrNull() ?: 0) < HORA_MEDIODIA }

        pintandoHoras = true
        rellenarGrupo(grupoHorasManana, manana, seleccion)
        rellenarGrupo(grupoHorasMediodia, mediodia, seleccion)
        pintandoHoras = false
        contenedorHoras.isVisible = horas.isNotEmpty()
        // Con un solo tramo, su título no aporta nada.
        val dosTramos = manana.isNotEmpty() && mediodia.isNotEmpty()
        etiquetaHorasManana.isVisible = dosTramos
        etiquetaHorasMediodia.isVisible = dosTramos
        botonReintentarHoras.isVisible = estado is EstadoHoras.Error

        val (texto, esError) = when {
            errorHora != null -> errorHora to true
            estado is EstadoHoras.Cargando -> getString(R.string.ayuda_hora_cargando) to false
            estado is EstadoHoras.Disponibles ->
                (if (seleccion != null) null else resources.getQuantityString(R.plurals.ayuda_hora_disponibles, horas.size, horas.size)) to false
            estado is EstadoHoras.SinHuecos -> getString(R.string.error_hora_sin_huecos) to true
            estado is EstadoHoras.Error -> estado.mensaje to true
            else -> getString(R.string.ayuda_hora_sin_fecha) to false
        }
        textoEstadoHoras.isVisible = texto != null || botonReintentarHoras.isVisible
        textoEstadoHoras.text = texto
        textoEstadoHoras.setTextColor(
            MaterialColors.getColor(textoEstadoHoras, if (esError) androidx.appcompat.R.attr.colorError else com.google.android.material.R.attr.colorOnSurfaceVariant)
        )
        // Como en los campos con caja: la etiqueta se pone en rojo cuando falta elegir la hora.
        etiquetaHora.setTextColor(
            MaterialColors.getColor(etiquetaHora, if (errorHora != null) androidx.appcompat.R.attr.colorError else com.google.android.material.R.attr.colorOnSurfaceVariant)
        )
    }

    /** Datos de la última reserva (o de «Reservar otra igual»). */
    private fun rellenar(datos: DatosCliente) = with(binding) {
        listOf(
            editNombreCliente to datos.nombre,
            editTelefono to datos.telefono,
            editEmail to datos.email,
            editModeloCoche to datos.modelo
        ).forEach { (edit, valor) ->
            if (datos.sobrescribir || edit.text.isNullOrBlank()) edit.setText(valor)
        }
        if (datos.sobrescribir) scroll.post { scroll.smoothScrollTo(0, 0) }
    }

    // ── Día ───────────────────────────────────────────────────────

    private fun abrirCalendario() {
        if (childFragmentManager.findFragmentByTag(TAG_CALENDARIO) != null) return
        val primero = Formatos.primerDiaReservable()
        val ultimo = LocalDate.now().plusDays(CitaViewModel.DIAS_MAXIMOS)
        val restricciones = CalendarConstraints.Builder()
            .setStart(ValidadorDias.aMilisUtc(primero.withDayOfMonth(1)))
            .setEnd(ValidadorDias.aMilisUtc(ultimo))
            .setValidator(ValidadorDias.de(primero, ultimo, viewModel.diasCerrados.value.orEmpty()))
            .build()

        val calendario = MaterialDatePicker.Builder.datePicker()
            .setTitleText(R.string.titulo_elegir_fecha)
            .setSelection(ValidadorDias.aMilisUtc(viewModel.fecha.value ?: primero))
            .setCalendarConstraints(restricciones)
            .build()
        conectarCalendario(calendario)
        calendario.show(childFragmentManager, TAG_CALENDARIO)
    }

    private fun conectarCalendario(calendario: MaterialDatePicker<Long>) {
        calendario.addOnPositiveButtonClickListener { seleccion ->
            seleccion?.let { viewModel.elegirFecha(ValidadorDias.deMilisUtc(it)) }
        }
    }

    // ── Envío ─────────────────────────────────────────────────────

    private fun enviar() {
        with(binding) {
            val nombre = editNombreCliente.text?.toString()?.trim().orEmpty()
            val telefono = Formatos.normalizarTelefono(editTelefono.text?.toString().orEmpty())
            val email = editEmail.text?.toString()?.trim().orEmpty()
            val modelo = editModeloCoche.text?.toString()?.trim().orEmpty()

            // En el mismo orden que en pantalla, para ir al primer error.
            val errores = linkedMapOf<View, String?>(
                campoFecha to if (viewModel.fecha.value == null) getString(R.string.error_fecha_vacia) else null,
                etiquetaHora to if (viewModel.fecha.value != null && viewModel.hora.value == null)
                    getString(R.string.error_hora_vacia) else null,
                campoModelo to when {
                    modelo.isEmpty() -> getString(R.string.error_modelo_vacio)
                    !PATRON_MODELO.matches(modelo) -> getString(R.string.error_modelo_formato)
                    else -> null
                },
                campoTipoLavado to if (viewModel.tipoSeleccionado.value == null) getString(R.string.error_tipo_vacio) else null,
                campoNombre to when {
                    nombre.isEmpty() -> getString(R.string.error_nombre_vacio)
                    nombre.length < 2 -> getString(R.string.error_nombre_corto)
                    !PATRON_NOMBRE.matches(nombre) -> getString(R.string.error_nombre_formato)
                    else -> null
                },
                campoTelefono to when {
                    telefono.isEmpty() -> getString(R.string.error_telefono_vacio)
                    !PATRON_TELEFONO.matches(telefono) -> getString(R.string.error_telefono_formato)
                    else -> null
                },
                campoEmail to if (email.isNotEmpty() && !Patterns.EMAIL_ADDRESS.matcher(email).matches())
                    getString(R.string.error_email_formato) else null
            )
            errores.forEach { (vista, error) ->
                when (vista) {
                    is TextInputLayout -> {
                        if (error != null) vista.error = error
                    }
                    etiquetaHora -> {
                        errorHora = error
                        pintarHoras()
                    }
                }
            }

            val primerError = errores.entries.firstOrNull { it.value != null }
            if (primerError != null) {
                irA(primerError.key)
                (primerError.key as? TextInputLayout)?.editText?.takeIf { it.isFocusable }?.requestFocus()
                primerError.key.announceForAccessibility(primerError.value)
                return
            }

            viewModel.reservar(nombre, telefono, email, modelo)
        }
    }

    /** Desplaza hasta una vista que es hija directa de «contenido». */
    private fun irA(vista: View) {
        binding.scroll.post { binding.scroll.smoothScrollTo(0, (vista.top - 32).coerceAtLeast(0)) }
    }

    private fun mostrarExito(estado: EstadoReserva.Reservada) {
        limpiarSeleccion()
        val lavado = estado.opcion?.nombre ?: viewModel.nombreLavado(estado.cita.tipoLavado)
        HojaCita.mostrarConfirmacion(childFragmentManager, estado.cita, lavado, estado.opcion?.precio)
        // La hoja se guarda sola al girar la pantalla: el resultado ya está entregado.
        viewModel.resultadoMostrado()
    }

    private fun mostrarFallo(estado: EstadoReserva.Fallida) {
        val dialogo = MaterialAlertDialogBuilder(requireContext())
            .setTitle(if (estado.sinConexion) R.string.sin_conexion_titulo else R.string.error_reserva_titulo)
            .setMessage(estado.mensaje)
            .setNeutralButton(R.string.boton_llamar) { _, _ -> llamarAlLavadero() }
            .setOnDismissListener { viewModel.resultadoMostrado() }
        when (estado.codigo) {
            // La hora se ha ocupado: las horas libres ya se están recargando; llevar allí.
            409 -> dialogo.setPositiveButton(R.string.boton_elegir_otra_hora) { _, _ -> irA(binding.etiquetaHora) }
            // Demasiados intentos: reintentar ahora no serviría.
            429 -> dialogo.setPositiveButton(R.string.boton_cerrar, null)
            else -> dialogo
                .setPositiveButton(R.string.boton_reintentar) { _, _ -> enviar() }
                .setNegativeButton(R.string.boton_cerrar, null)
        }
        dialogo.show()
    }

    private fun llamarAlLavadero() = abrir("tel:" + getString(R.string.telefono_lavadero), Intent.ACTION_DIAL)

    private fun abrir(uri: String, accion: String) {
        try {
            startActivity(Intent(accion, Uri.parse(uri)))
        } catch (e: ActivityNotFoundException) {
            // Sin app que lo abra: no hay nada más que hacer.
        }
    }

    /**
     * Solo tras una reserva aceptada por el servidor. Se vacía la elección (lavado, día y hora);
     * nombre, teléfono, email y coche se quedan para la próxima.
     */
    private fun limpiarSeleccion() = with(binding) {
        listOf(campoModelo, campoTipoLavado, campoFecha, campoNombre, campoTelefono, campoEmail)
            .forEach { it.error = null }
        errorHora = null
        viewModel.limpiarSeleccion()
        scroll.scrollTo(0, 0)
    }

    override fun onDestroyView() {
        super.onDestroyView()
        _binding = null
    }

    companion object {
        private const val TAG_CALENDARIO = "calendario"

        /** Las horas desde esta van en el tramo «A mediodía». */
        private const val HORA_MEDIODIA = 12

        // Mismas reglas que valida el servidor (CitaDTO).
        private val PATRON_NOMBRE = Regex("^[\\p{L}\\s'\\-.]+$")
        private val PATRON_TELEFONO = Regex("^[6789]\\d{8}$")
        private val PATRON_MODELO = Regex("^[\\p{L}\\p{N}\\s\\-.]+$")
    }
}
