package com.example.citaslavadero.util

import android.os.Parcel
import android.os.Parcelable
import com.google.android.material.datepicker.CalendarConstraints
import java.time.DayOfWeek
import java.time.LocalDate

/**
 * Validador del calendario: solo deja elegir días en los que se puede reservar
 * (entre el primero y el último permitido, sin domingos ni días cerrados).
 * Trabaja con «epoch day»; el calendario de Material entrega milisegundos UTC.
 */
class ValidadorDias(
    private val primerDia: Long,
    private val ultimoDia: Long,
    private val cerrados: LongArray
) : CalendarConstraints.DateValidator {

    override fun isValid(date: Long): Boolean {
        val epochDay = Math.floorDiv(date, MS_POR_DIA)
        if (epochDay < primerDia || epochDay > ultimoDia) return false
        if (LocalDate.ofEpochDay(epochDay).dayOfWeek == DayOfWeek.SUNDAY) return false
        return cerrados.none { it == epochDay }
    }

    override fun describeContents(): Int = 0

    override fun writeToParcel(dest: Parcel, flags: Int) {
        dest.writeLong(primerDia)
        dest.writeLong(ultimoDia)
        dest.writeLongArray(cerrados)
    }

    companion object {
        const val MS_POR_DIA = 86_400_000L

        fun de(primer: LocalDate, ultimo: LocalDate, cerradosIso: Set<String>) = ValidadorDias(
            primer.toEpochDay(),
            ultimo.toEpochDay(),
            cerradosIso.mapNotNull { Formatos.parsearFecha(it)?.toEpochDay() }.toLongArray()
        )

        fun aMilisUtc(fecha: LocalDate): Long = fecha.toEpochDay() * MS_POR_DIA

        fun deMilisUtc(ms: Long): LocalDate = LocalDate.ofEpochDay(Math.floorDiv(ms, MS_POR_DIA))

        @JvmField
        val CREATOR = object : Parcelable.Creator<ValidadorDias> {
            override fun createFromParcel(source: Parcel) = ValidadorDias(
                source.readLong(),
                source.readLong(),
                source.createLongArray() ?: LongArray(0)
            )

            override fun newArray(size: Int) = arrayOfNulls<ValidadorDias>(size)
        }
    }
}
