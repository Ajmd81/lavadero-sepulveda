package com.example.citaslavadero.database

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

@Database(entities = [Cita::class], version = 3, exportSchema = false)
abstract class BaseDeDatosCitas : RoomDatabase() {
    abstract fun citaDao(): CitaDao

    companion object {
        @Volatile
        private var INSTANCIA: BaseDeDatosCitas? = null

        /**
         * v1 → v2: la fecha pasa de dd/MM/yyyy a yyyy-MM-dd (para ordenar y para la API)
         * y se añade el id de la cita en el servidor.
         */
        val MIGRACION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE citas ADD COLUMN remoteId INTEGER")
                db.execSQL(
                    """
                    UPDATE citas
                    SET fecha = substr(fecha, 7, 4) || '-' || substr(fecha, 4, 2) || '-' || substr(fecha, 1, 2)
                    WHERE fecha LIKE '__/__/____'
                    """.trimIndent()
                )
            }
        }

        /** v2 → v3: datos para consultar el estado real en el servidor y calcular el plazo del Bizum. */
        val MIGRACION_2_3 = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE citas ADD COLUMN publicId TEXT")
                db.execSQL("ALTER TABLE citas ADD COLUMN creadaEn INTEGER")
                db.execSQL("ALTER TABLE citas ADD COLUMN pagoRecibido INTEGER NOT NULL DEFAULT 0")
                db.execSQL("ALTER TABLE citas ADD COLUMN comprobadaEn INTEGER")
            }
        }

        fun obtenerBaseDeDatos(contexto: Context): BaseDeDatosCitas {
            return INSTANCIA ?: synchronized(this) {
                val instancia = Room.databaseBuilder(
                    contexto.applicationContext,
                    BaseDeDatosCitas::class.java,
                    "base_datos_citas"
                )
                    .addMigrations(MIGRACION_1_2, MIGRACION_2_3)
                    .build()
                INSTANCIA = instancia
                instancia
            }
        }
    }
}
