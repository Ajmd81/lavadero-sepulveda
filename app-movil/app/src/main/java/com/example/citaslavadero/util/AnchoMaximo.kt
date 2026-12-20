package com.example.citaslavadero.util

import android.view.View
import kotlin.math.max

/**
 * En pantallas anchas (tableta, móvil en horizontal) el contenido no se estira de borde a borde:
 * se queda en una columna de [maxDp] centrada, añadiendo margen interior a los lados.
 */
object AnchoMaximo {

    const val COLUMNA_DP = 600

    /**
     * @param contenedor la vista que ocupa todo el ancho (se mide su anchura).
     * @param objetivo la vista a la que se le ajusta el padding lateral (puede ser la misma).
     */
    fun aplicar(contenedor: View, objetivo: View = contenedor, maxDp: Int = COLUMNA_DP) {
        val inicio = objetivo.paddingStart
        val fin = objetivo.paddingEnd
        val maxPx = (maxDp * contenedor.resources.displayMetrics.density).toInt()
        contenedor.addOnLayoutChangeListener { v, izquierda, _, derecha, _, _, _, _, _ ->
            val extra = max(0, (derecha - izquierda - maxPx) / 2)
            if (objetivo.paddingStart != inicio + extra || objetivo.paddingEnd != fin + extra) {
                v.post { objetivo.setPaddingRelative(inicio + extra, objetivo.paddingTop, fin + extra, objetivo.paddingBottom) }
            }
        }
    }
}
