package com.example.citaslavadero

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import androidx.core.view.isVisible
import androidx.fragment.app.Fragment
import androidx.fragment.app.activityViewModels
import androidx.recyclerview.widget.LinearLayoutManager
import com.example.citaslavadero.database.Cita
import com.example.citaslavadero.database.EstadosCita
import com.example.citaslavadero.databinding.FragmentListaCitasBinding
import com.example.citaslavadero.util.Formatos
import com.example.citaslavadero.util.AnchoMaximo
import java.time.LocalDate

/** «Mis citas»: las reservadas desde este móvil, próximas primero y agrupadas por día. */
class FragmentoListaCitas : Fragment() {

    private var _binding: FragmentListaCitasBinding? = null
    private val binding get() = _binding!!
    private val viewModel: CitaViewModel by activityViewModels()
    private val adapter = CitasAdapter(onCitaClick = ::mostrarDetalle)

    /** El círculo de carga solo se ve si el cliente ha tirado de la lista (no en las comprobaciones automáticas). */
    private var recargaManual = false

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = FragmentListaCitasBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        binding.recyclerViewCitas.layoutManager = LinearLayoutManager(requireContext())
        binding.recyclerViewCitas.adapter = adapter
        binding.botonReservarVacio.setOnClickListener { (activity as? MainActivity)?.irAReservar() }
        AnchoMaximo.aplicar(binding.recyclerViewCitas)

        binding.recargar.setOnRefreshListener {
            recargaManual = true
            viewModel.sincronizarCitas(manual = true)
        }
        viewModel.sincronizando.observe(viewLifecycleOwner) { ocupado ->
            if (!ocupado) {
                recargaManual = false
                binding.recargar.isRefreshing = false
            } else if (recargaManual) {
                binding.recargar.isRefreshing = true
            }
        }
        viewModel.avisoEstado.observe(viewLifecycleOwner) { aviso ->
            if (aviso != null) {
                (activity as? MainActivity)?.aviso(aviso)?.show()
                viewModel.avisoEstadoMostrado()
            }
        }

        viewModel.citas.observe(viewLifecycleOwner) { citas ->
            adapter.submitList(construirFilas(citas))
            binding.vistaVacia.isVisible = citas.isEmpty()
            binding.recargar.isVisible = citas.isNotEmpty()
        }
        // Cuando llega el catálogo, los nombres y precios de los lavados pueden cambiar.
        viewModel.tiposLavado.observe(viewLifecycleOwner) {
            viewModel.citas.value?.let { adapter.submitList(construirFilas(it)) }
        }

        childFragmentManager.setFragmentResultListener(HojaCita.CLAVE_RESULTADO, viewLifecycleOwner) { _, resultado ->
            val id = resultado.getInt(HojaCita.RES_CITA_ID)
            val cita = viewModel.citas.value?.firstOrNull { it.id == id } ?: return@setFragmentResultListener
            when (resultado.getString(HojaCita.RES_ACCION)) {
                HojaCita.ACCION_QUITAR -> quitar(cita)
                HojaCita.ACCION_BIZUM_HECHO -> marcarBizumHecho(cita)
                HojaCita.ACCION_REPETIR -> {
                    viewModel.repetir(cita)
                    (activity as? MainActivity)?.irAReservar()
                }
            }
        }
    }

    private fun construirFilas(citas: List<Cita>): List<FilaCitas> {
        val hoy = LocalDate.now()
        val (proximas, pasadas) = citas.partition { (Formatos.parsearFecha(it.fecha) ?: hoy) >= hoy }
        val filas = mutableListOf<FilaCitas>()

        // Próximas: ya vienen ordenadas (fecha y hora ascendentes).
        proximas.groupBy { it.fecha }.forEach { (fechaIso, delDia) ->
            val fecha = Formatos.parsearFecha(fechaIso)
            filas += FilaCitas.Cabecera(
                when (fecha) {
                    hoy -> getString(R.string.cabecera_hoy)
                    hoy.plusDays(1) -> getString(R.string.cabecera_manana)
                    null -> fechaIso
                    else -> Formatos.fechaLargaMayuscula(fecha)
                }
            )
            delDia.forEach { filas += fila(it, pasada = false) }
        }

        // Pasadas: la más reciente primero.
        if (pasadas.isNotEmpty()) {
            filas += FilaCitas.Cabecera(getString(R.string.cabecera_pasadas))
            pasadas.asReversed().forEach { filas += fila(it, pasada = true) }
        }
        return filas
    }

    private fun fila(cita: Cita, pasada: Boolean): FilaCitas.Fila {
        val fecha = Formatos.parsearFecha(cita.fecha)
        val hora = if (pasada && fecha != null) "${Formatos.fechaCorta(fecha)} · ${cita.hora}" else cita.hora
        val faltaBizum = !pasada && cita.estado == EstadosCita.PENDIENTE && !cita.pagoRecibido && cita.remoteId != null
        val precio = viewModel.precioLavado(cita.tipoLavado)
        val textoPago = if (faltaBizum && precio != null) {
            val deposito = Formatos.precio(precio / 2)
            val plazo = Formatos.plazoBizum(cita.fecha, cita.hora, cita.creadaEn)
            if (plazo != null) getString(R.string.item_pago_pendiente_plazo, deposito, Formatos.momento(plazo))
            else getString(R.string.item_pago_pendiente, deposito)
        } else null
        return FilaCitas.Fila(
            cita = cita,
            hora = hora,
            lavado = viewModel.nombreLavado(cita.tipoLavado),
            estado = if (pasada) null else textoEstado(cita.estado),
            tono = when {
                faltaBizum -> TonoEstado.ACCION
                cita.estado == EstadosCita.CANCELADA || cita.estado == EstadosCita.NO_PRESENTADO -> TonoEstado.ALERTA
                cita.estado == EstadosCita.CONFIRMADA || cita.estado == EstadosCita.EN_PROCESO -> TonoEstado.HECHO
                else -> TonoEstado.NEUTRO
            },
            textoPago = textoPago
        )
    }

    private fun textoEstado(estado: String) = when (estado) {
        EstadosCita.PENDIENTE -> getString(R.string.estado_pendiente)
        EstadosCita.PAGO_ENVIADO -> getString(R.string.estado_pago_enviado)
        EstadosCita.CONFIRMADA -> getString(R.string.estado_confirmada)
        EstadosCita.EN_PROCESO -> getString(R.string.estado_en_proceso)
        EstadosCita.COMPLETADA -> getString(R.string.estado_completada)
        EstadosCita.NO_PRESENTADO -> getString(R.string.estado_no_presentado)
        EstadosCita.CANCELADA -> getString(R.string.estado_cancelada)
        else -> getString(R.string.estado_otro, estado.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() })
    }

    private fun mostrarDetalle(cita: Cita) {
        HojaCita.mostrarDetalle(
            childFragmentManager,
            cita,
            viewModel.nombreLavado(cita.tipoLavado),
            viewModel.precioLavado(cita.tipoLavado)
        )
    }

    /** Quita la cita solo de este móvil, con opción de deshacer. */
    private fun quitar(cita: Cita) {
        viewModel.quitarDeLista(cita)
        (activity as? MainActivity ?: return).aviso(R.string.cita_quitada)
            .setAction(R.string.boton_deshacer) { viewModel.restaurarEnLista(cita) }
            .show()
    }

    /** Anota en este móvil que el Bizum está hecho, hasta que el lavadero lo registre. */
    private fun marcarBizumHecho(cita: Cita) {
        viewModel.marcarPagoEnviado(cita)
        (activity as? MainActivity ?: return).aviso(R.string.bizum_marcado)
            .setAction(R.string.boton_deshacer) { viewModel.restaurarEnLista(cita) }
            .show()
    }

    override fun onDestroyView() {
        super.onDestroyView()
        _binding = null
    }
}
