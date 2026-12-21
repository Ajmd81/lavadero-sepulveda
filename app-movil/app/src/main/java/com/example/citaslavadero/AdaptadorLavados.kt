package com.example.citaslavadero

import android.content.Context
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.Filter
import com.example.citaslavadero.databinding.ItemOpcionLavadoBinding
import com.example.citaslavadero.repository.OpcionLavado
import com.example.citaslavadero.util.Formatos

/**
 * Opciones del desplegable «Tipo de lavado»: nombre, qué incluye y precio, para comparar de un vistazo.
 * Nunca filtra: el campo no se escribe, solo se elige (así tampoco se «pierden» opciones al girar la pantalla).
 */
class AdaptadorLavados(
    context: Context,
    private val opciones: List<OpcionLavado>
) : ArrayAdapter<OpcionLavado>(context, R.layout.item_opcion_lavado, opciones) {

    override fun getView(position: Int, convertView: View?, parent: ViewGroup): View {
        val binding = convertView?.let(ItemOpcionLavadoBinding::bind)
            ?: ItemOpcionLavadoBinding.inflate(LayoutInflater.from(context), parent, false)
        val opcion = opciones[position]
        binding.textoNombre.text = opcion.nombre
        binding.textoPrecio.text = Formatos.precio(opcion.precio)
        binding.textoDescripcion.text = opcion.descripcion
        binding.textoDescripcion.visibility = if (opcion.descripcion.isNullOrBlank()) View.GONE else View.VISIBLE
        binding.root.contentDescription = listOfNotNull(
            context.getString(R.string.opcion_lavado, opcion.nombre, Formatos.precio(opcion.precio)),
            opcion.descripcion
        ).joinToString(". ")
        return binding.root
    }

    override fun getFilter(): Filter = sinFiltro

    private val sinFiltro = object : Filter() {
        override fun performFiltering(constraint: CharSequence?) =
            FilterResults().apply { values = opciones; count = opciones.size }

        override fun publishResults(constraint: CharSequence?, results: FilterResults?) = notifyDataSetChanged()

        /** Texto que queda en el campo al elegir: «Nombre · precio». */
        override fun convertResultToString(resultValue: Any?): CharSequence =
            (resultValue as? OpcionLavado)?.let { etiqueta(context, it) } ?: ""
    }

    companion object {
        fun etiqueta(context: Context, opcion: OpcionLavado): String =
            context.getString(R.string.opcion_lavado, opcion.nombre, Formatos.precio(opcion.precio))
    }
}
