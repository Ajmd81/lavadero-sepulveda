package com.example.citaslavadero

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import androidx.core.os.bundleOf
import androidx.core.view.isVisible
import androidx.fragment.app.FragmentManager
import androidx.fragment.app.setFragmentResult
import com.example.citaslavadero.database.Cita
import com.example.citaslavadero.database.EstadosCita
import com.example.citaslavadero.databinding.FilaCopiableBinding
import com.example.citaslavadero.databinding.HojaCitaBinding
import com.example.citaslavadero.util.Formatos
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.bottomsheet.BottomSheetDialogFragment
import com.google.android.material.snackbar.Snackbar
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

/**
 * Hoja inferior de una cita.
 * - Confirmación, justo después de reservar: cuándo, dónde, y el Bizum con sus datos para copiar.
 * - Detalle, desde «Mis citas»: lo mismo, el estado comprobado con el lavadero y las acciones.
 * Las acciones que afectan a la pantalla de debajo se devuelven con setFragmentResult([CLAVE_RESULTADO]).
 * Es un DialogFragment: sobrevive al giro de pantalla con sus argumentos.
 */
class HojaCita : BottomSheetDialogFragment() {

    private var _binding: HojaCitaBinding? = null
    private val binding get() = _binding!!

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = HojaCitaBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onStart() {
        super.onStart()
        // Abrir entera: lo importante (los datos del Bizum) no debe quedar bajo el borde.
        (dialog as? BottomSheetDialog)?.behavior?.apply {
            state = BottomSheetBehavior.STATE_EXPANDED
            skipCollapsed = true
        }
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        val args = requireArguments()
        val modo = args.getString(ARG_MODO)
        val estado = args.getString(ARG_ESTADO).orEmpty()
        val fechaIso = args.getString(ARG_FECHA).orEmpty()
        val hora = args.getString(ARG_HORA).orEmpty()
        val fecha = Formatos.parsearFecha(fechaIso)
        val pasada = fecha != null && fecha < LocalDate.now()
        val cancelada = estado == EstadosCita.CANCELADA || estado == EstadosCita.NO_PRESENTADO
        val remoteId = args.getLong(ARG_REMOTE_ID, -1L).takeIf { it > 0 }
        val precio = args.getDouble(ARG_PRECIO, Double.NaN).takeUnless { it.isNaN() }
        val email = args.getString(ARG_EMAIL).orEmpty()
        val creadaEn = args.getLong(ARG_CREADA_EN, -1L).takeIf { it > 0 }
        val comprobadaEn = args.getLong(ARG_COMPROBADA_EN, -1L).takeIf { it > 0 }
        val pagoRecibido = args.getBoolean(ARG_PAGO_RECIBIDO)
        val telefonoVisible = getString(R.string.telefono_lavadero_visible)

        val faltaBizum = estado == EstadosCita.PENDIENTE && !pagoRecibido && !pasada && remoteId != null && precio != null

        with(binding) {
            textoTitulo.text = when {
                modo == MODO_CONFIRMACION && estado == EstadosCita.PENDIENTE -> getString(R.string.exito_titulo_pendiente)
                modo == MODO_CONFIRMACION -> getString(R.string.exito_titulo)
                else -> args.getString(ARG_LAVADO)
            }
            val cuando = fecha?.let(Formatos::fechaLargaMayuscula) ?: fechaIso
            textoCuando.text = getString(R.string.cita_cuando, cuando, hora)
            textoServicio.text = if (modo == MODO_CONFIRMACION) {
                listOf(args.getString(ARG_LAVADO), args.getString(ARG_COCHE)).filterNot { it.isNullOrBlank() }.joinToString(" · ")
            } else {
                args.getString(ARG_COCHE)
            }

            // Dónde: solo si todavía hay que ir.
            bloqueDonde.isVisible = !pasada && !cancelada
            textosDonde.contentDescription = listOf(
                getString(R.string.donde_titulo),
                getString(R.string.direccion_calle),
                getString(R.string.direccion_referencia)
            ).joinToString(": ")
            botonComoLlegar.setOnClickListener { abrir(getString(R.string.url_mapa)) }

            bloquePago.isVisible = faltaBizum
            if (faltaBizum) {
                val plazo = Formatos.plazoBizum(fechaIso, hora, creadaEn)
                textoPagoExplicacion.text = if (plazo != null) {
                    getString(R.string.pago_explicacion_plazo, Formatos.momento(plazo))
                } else {
                    getString(R.string.pago_explicacion)
                }
                val importe = Formatos.precio(precio!! / 2)
                val concepto = getString(R.string.pago_concepto, remoteId!!)
                pintarFila(filaImporte, R.string.pago_importe, importe, importe.removeSuffix(" €"))
                pintarFila(filaNumero, R.string.pago_numero, telefonoVisible, getString(R.string.telefono_lavadero))
                pintarFila(filaConcepto, R.string.pago_concepto_etiqueta, concepto, concepto)
            }

            val notas = mutableListOf<String>()
            if (modo == MODO_CONFIRMACION) {
                if (email.isNotBlank()) notas += getString(R.string.exito_email, email)
            } else if (!pasada) {
                when {
                    cancelada -> notas += getString(R.string.detalle_cancelada, telefonoVisible)
                    estado == EstadosCita.PAGO_ENVIADO -> notas += getString(R.string.detalle_pago_enviado)
                    pagoRecibido -> notas += getString(R.string.detalle_pago_recibido)
                }
                notas += if (comprobadaEn != null) {
                    getString(R.string.detalle_comprobado, Formatos.momento(aFechaHora(comprobadaEn)))
                } else {
                    getString(R.string.detalle_estado_local)
                }
                if (!cancelada) notas += getString(R.string.detalle_cambiar, telefonoVisible)
            }
            textoNota.isVisible = notas.isNotEmpty()
            textoNota.text = notas.joinToString("\n\n")
        }

        if (modo == MODO_CONFIRMACION) {
            if (faltaBizum) {
                // Quien paga en el momento lo anota aquí mismo, sin ir a «Mis citas».
                botones(
                    principal = R.string.boton_bizum_hecho to { responder(ACCION_BIZUM_HECHO) },
                    secundario = R.string.boton_lo_hare_luego to { dismiss() },
                    terciario = R.string.boton_ver_mis_citas to { responder(ACCION_VER_MIS_CITAS) }
                )
            } else {
                botones(
                    principal = R.string.boton_hecho to { dismiss() },
                    secundario = R.string.boton_ver_mis_citas to { responder(ACCION_VER_MIS_CITAS) }
                )
            }
        } else when {
            pasada -> botones(
                principal = R.string.boton_repetir to { responder(ACCION_REPETIR) },
                terciario = R.string.boton_quitar_lista to { responder(ACCION_QUITAR) }
            )
            faltaBizum -> botones(
                principal = R.string.boton_bizum_hecho to { responder(ACCION_BIZUM_HECHO) },
                secundario = R.string.boton_llamar to { llamar() },
                terciario = R.string.boton_quitar_lista to { responder(ACCION_QUITAR) }
            )
            else -> botones(
                principal = R.string.boton_llamar to { llamar() },
                terciario = R.string.boton_quitar_lista to { responder(ACCION_QUITAR) }
            )
        }
    }

    private fun aFechaHora(epochMs: Long): LocalDateTime =
        LocalDateTime.ofInstant(Instant.ofEpochMilli(epochMs), ZoneId.systemDefault())

    private fun pintarFila(fila: FilaCopiableBinding, etiqueta: Int, valor: String, paraCopiar: String) {
        val nombre = getString(etiqueta)
        fila.textoEtiqueta.text = nombre
        fila.textoValor.text = valor
        fila.textos.contentDescription = "$nombre: $valor"
        fila.botonCopiar.contentDescription = getString(R.string.accion_copiar, nombre.lowercase(Formatos.ES))
        fila.botonCopiar.setOnClickListener { copiar(nombre, paraCopiar) }
    }

    private fun copiar(etiqueta: String, texto: String) {
        val portapapeles = requireContext().getSystemService(ClipboardManager::class.java) ?: return
        portapapeles.setPrimaryClip(ClipData.newPlainText(etiqueta, texto))
        // Desde Android 13 el sistema ya avisa de lo copiado.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            Snackbar.make(binding.root, R.string.copiado, Snackbar.LENGTH_SHORT).show()
        }
    }

    private fun botones(
        principal: Pair<Int, () -> Unit>,
        secundario: Pair<Int, () -> Unit>? = null,
        terciario: Pair<Int, () -> Unit>? = null
    ) = with(binding) {
        listOf(botonPrincipal to principal, botonSecundario to secundario, botonTerciario to terciario)
            .forEach { (boton, accion) ->
                boton.isVisible = accion != null
                if (accion != null) {
                    boton.setText(accion.first)
                    boton.setOnClickListener { accion.second() }
                }
            }
    }

    private fun responder(accion: String) {
        setFragmentResult(CLAVE_RESULTADO, bundleOf(RES_ACCION to accion, RES_CITA_ID to requireArguments().getInt(ARG_CITA_ID)))
        dismiss()
    }

    private fun llamar() = abrir("tel:" + getString(R.string.telefono_lavadero), Intent.ACTION_DIAL)

    private fun abrir(uri: String, accion: String = Intent.ACTION_VIEW) {
        try {
            startActivity(Intent(accion, Uri.parse(uri)))
        } catch (e: ActivityNotFoundException) {
            // Sin app para abrirlo (móvil sin navegador o sin teléfono): no hay nada que hacer.
        }
    }

    override fun onDestroyView() {
        super.onDestroyView()
        _binding = null
    }

    companion object {
        const val CLAVE_RESULTADO = "hoja_cita"
        const val RES_ACCION = "accion"
        const val RES_CITA_ID = "cita_id"

        const val ACCION_VER_MIS_CITAS = "ver_mis_citas"
        const val ACCION_QUITAR = "quitar"
        const val ACCION_BIZUM_HECHO = "bizum_hecho"
        const val ACCION_REPETIR = "repetir"

        private const val TAG = "hoja_cita"
        private const val MODO_CONFIRMACION = "confirmacion"
        private const val MODO_DETALLE = "detalle"

        private const val ARG_MODO = "modo"
        private const val ARG_CITA_ID = "cita_id"
        private const val ARG_FECHA = "fecha"
        private const val ARG_HORA = "hora"
        private const val ARG_LAVADO = "lavado"
        private const val ARG_COCHE = "coche"
        private const val ARG_EMAIL = "email"
        private const val ARG_ESTADO = "estado"
        private const val ARG_REMOTE_ID = "remote_id"
        private const val ARG_PRECIO = "precio"
        private const val ARG_CREADA_EN = "creada_en"
        private const val ARG_COMPROBADA_EN = "comprobada_en"
        private const val ARG_PAGO_RECIBIDO = "pago_recibido"

        fun mostrarConfirmacion(fm: FragmentManager, cita: Cita, lavado: String, precio: Double?) =
            mostrar(fm, MODO_CONFIRMACION, cita, lavado, precio)

        fun mostrarDetalle(fm: FragmentManager, cita: Cita, lavado: String, precio: Double?) =
            mostrar(fm, MODO_DETALLE, cita, lavado, precio)

        private fun mostrar(fm: FragmentManager, modo: String, cita: Cita, lavado: String, precio: Double?) {
            if (fm.findFragmentByTag(TAG) != null || fm.isStateSaved) return
            HojaCita().apply {
                arguments = bundleOf(
                    ARG_MODO to modo,
                    ARG_CITA_ID to cita.id,
                    ARG_FECHA to cita.fecha,
                    ARG_HORA to cita.hora,
                    ARG_LAVADO to lavado,
                    ARG_COCHE to cita.modeloCoche,
                    ARG_EMAIL to cita.email,
                    ARG_ESTADO to cita.estado,
                    ARG_REMOTE_ID to (cita.remoteId ?: -1L),
                    ARG_PRECIO to (precio ?: Double.NaN),
                    ARG_CREADA_EN to (cita.creadaEn ?: -1L),
                    ARG_COMPROBADA_EN to (cita.comprobadaEn ?: -1L),
                    ARG_PAGO_RECIBIDO to cita.pagoRecibido
                )
            }.show(fm, TAG)
        }
    }
}
