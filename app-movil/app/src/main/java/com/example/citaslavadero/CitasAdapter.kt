package com.example.citaslavadero

import android.content.res.ColorStateList
import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.core.view.ViewCompat
import androidx.core.view.isVisible
import androidx.core.view.accessibility.AccessibilityNodeInfoCompat.AccessibilityActionCompat
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import com.example.citaslavadero.database.Cita
import com.example.citaslavadero.databinding.ItemCabeceraCitasBinding
import com.example.citaslavadero.databinding.ItemCitaBinding
import com.google.android.material.R as MaterialR
import com.google.android.material.color.MaterialColors

/** Filas de «Mis citas»: encabezados de día y citas. */
sealed class FilaCitas {
    abstract val clave: String

    data class Cabecera(val texto: String) : FilaCitas() {
        override val clave get() = "cabecera:$texto"
    }

    data class Fila(
        val cita: Cita,
        val hora: String,
        val lavado: String,
        /** Texto del chip de estado; null en las citas pasadas (su estado guardado ya no dice nada útil). */
        val estado: String?,
        val tono: TonoEstado,
        /** «Falta el Bizum de…», solo si hay que pagar. */
        val textoPago: String?
    ) : FilaCitas() {
        override val clave get() = "cita:${cita.id}"
    }
}

/** Color del chip: ámbar (terciario) solo cuando el cliente tiene algo que hacer; rojo si se ha cancelado. */
enum class TonoEstado { ACCION, HECHO, NEUTRO, ALERTA }

class CitasAdapter(
    private val onCitaClick: (Cita) -> Unit
) : ListAdapter<FilaCitas, RecyclerView.ViewHolder>(Diferencias) {

    override fun getItemViewType(position: Int) = when (getItem(position)) {
        is FilaCitas.Cabecera -> TIPO_CABECERA
        is FilaCitas.Fila -> TIPO_CITA
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
        val inflater = LayoutInflater.from(parent.context)
        return if (viewType == TIPO_CABECERA) {
            CabeceraViewHolder(ItemCabeceraCitasBinding.inflate(inflater, parent, false))
        } else {
            CitaViewHolder(ItemCitaBinding.inflate(inflater, parent, false))
        }
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
        when (val fila = getItem(position)) {
            is FilaCitas.Cabecera -> (holder as CabeceraViewHolder).bind(fila)
            is FilaCitas.Fila -> (holder as CitaViewHolder).bind(fila)
        }
    }

    class CabeceraViewHolder(private val binding: ItemCabeceraCitasBinding) : RecyclerView.ViewHolder(binding.root) {
        fun bind(fila: FilaCitas.Cabecera) {
            binding.textoCabecera.text = fila.texto
        }
    }

    inner class CitaViewHolder(private val binding: ItemCitaBinding) : RecyclerView.ViewHolder(binding.root) {

        init {
            binding.root.setOnClickListener {
                val fila = getItem(bindingAdapterPosition.takeIf { it != RecyclerView.NO_POSITION } ?: return@setOnClickListener)
                if (fila is FilaCitas.Fila) onCitaClick(fila.cita)
            }
            // TalkBack: «doble toque para ver detalles».
            ViewCompat.replaceAccessibilityAction(
                binding.root,
                AccessibilityActionCompat.ACTION_CLICK,
                binding.root.context.getString(R.string.accion_ver_detalle),
                null
            )
        }

        fun bind(fila: FilaCitas.Fila) = with(binding) {
            textoHora.text = fila.hora
            textoTipoLavado.text = fila.lavado
            textoCoche.text = fila.cita.modeloCoche
            // Si falta el Bizum lo dice la línea ámbar; el chip repetiría lo mismo.
            val estadoVisible = fila.estado?.takeIf { fila.textoPago == null }
            chipEstado.isVisible = estadoVisible != null
            chipEstado.text = fila.estado
            val (fondo, texto) = when (fila.tono) {
                TonoEstado.ACCION -> MaterialR.attr.colorTertiaryContainer to MaterialR.attr.colorOnTertiaryContainer
                TonoEstado.HECHO -> MaterialR.attr.colorPrimaryContainer to MaterialR.attr.colorOnPrimaryContainer
                TonoEstado.NEUTRO -> MaterialR.attr.colorSecondaryContainer to MaterialR.attr.colorOnSecondaryContainer
                TonoEstado.ALERTA -> MaterialR.attr.colorErrorContainer to MaterialR.attr.colorOnErrorContainer
            }
            chipEstado.chipBackgroundColor = ColorStateList.valueOf(MaterialColors.getColor(chipEstado, fondo))
            chipEstado.setTextColor(MaterialColors.getColor(chipEstado, texto))
            chipEstado.chipStrokeWidth = 0f
            textoPago.isVisible = fila.textoPago != null
            textoPago.text = fila.textoPago
            root.contentDescription = listOfNotNull(fila.hora, fila.lavado, fila.cita.modeloCoche, estadoVisible, fila.textoPago)
                .joinToString(", ")
        }
    }

    private object Diferencias : DiffUtil.ItemCallback<FilaCitas>() {
        override fun areItemsTheSame(oldItem: FilaCitas, newItem: FilaCitas) = oldItem.clave == newItem.clave
        override fun areContentsTheSame(oldItem: FilaCitas, newItem: FilaCitas) = oldItem == newItem
    }

    companion object {
        private const val TIPO_CABECERA = 0
        private const val TIPO_CITA = 1
    }
}
