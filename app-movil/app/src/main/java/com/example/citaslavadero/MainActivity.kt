package com.example.citaslavadero

import android.os.Bundle
import androidx.activity.viewModels
import androidx.annotation.StringRes
import androidx.appcompat.app.AppCompatActivity
import androidx.fragment.app.Fragment
import com.example.citaslavadero.databinding.ActivityMainBinding
import com.google.android.material.snackbar.Snackbar

/**
 * Dos pestañas: Reservar y Mis citas.
 * Las pantallas se ocultan y se muestran (no se recrean) para no perder lo escrito al cambiar de pestaña.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private val viewModel: CitaViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        if (savedInstanceState == null) {
            supportFragmentManager.beginTransaction()
                .add(R.id.fragment_container, FragmentoNuevaCita(), TAG_RESERVAR)
                .add(R.id.fragment_container, FragmentoListaCitas(), TAG_MIS_CITAS)
                .commitNow()
        }

        binding.bottomNavigation.setOnItemSelectedListener { item ->
            mostrar(item.itemId)
            true
        }
        binding.bottomNavigation.setOnItemReselectedListener { /* nada: ya está en esa pestaña */ }

        mostrar(binding.bottomNavigation.selectedItemId)
    }

    override fun onRestoreInstanceState(savedInstanceState: Bundle) {
        super.onRestoreInstanceState(savedInstanceState)
        // La barra inferior recupera su pestaña aquí; sincronizar pantalla y título.
        mostrar(binding.bottomNavigation.selectedItemId)
    }

    override fun onResume() {
        super.onResume()
        // Si antes no había red, volver a intentarlo al volver a la app.
        if (viewModel.hayConexion.value == false || viewModel.tiposLavado.value.isNullOrEmpty()) {
            viewModel.cargarCatalogos()
        }
        // Al volver a la app, el lavadero puede haber confirmado o cambiado alguna cita.
        if (binding.bottomNavigation.selectedItemId == R.id.fragmentoListaCitas) viewModel.sincronizarCitas()
    }

    /** Aviso breve sobre la barra inferior (sin taparla). */
    fun aviso(@StringRes texto: Int): Snackbar = aviso(getString(texto))

    fun aviso(texto: CharSequence): Snackbar =
        Snackbar.make(binding.root, texto, Snackbar.LENGTH_LONG).setAnchorView(binding.bottomNavigation)

    fun irAMisCitas() {
        binding.bottomNavigation.selectedItemId = R.id.fragmentoListaCitas
    }

    fun irAReservar() {
        binding.bottomNavigation.selectedItemId = R.id.fragmentoNuevaCita
    }

    private fun mostrar(itemId: Int) {
        val esMisCitas = itemId == R.id.fragmentoListaCitas
        val reservar = fragmento(TAG_RESERVAR) ?: return
        val misCitas = fragmento(TAG_MIS_CITAS) ?: return
        supportFragmentManager.beginTransaction()
            .apply { if (esMisCitas) hide(reservar).show(misCitas) else show(reservar).hide(misCitas) }
            .commit()
        binding.toolbar.setTitle(if (esMisCitas) R.string.titulo_mis_citas else R.string.titulo_reservar)
        if (esMisCitas) viewModel.sincronizarCitas()
    }

    private fun fragmento(tag: String): Fragment? = supportFragmentManager.findFragmentByTag(tag)

    companion object {
        private const val TAG_RESERVAR = "reservar"
        private const val TAG_MIS_CITAS = "mis_citas"
    }
}
