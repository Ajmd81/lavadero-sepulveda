package com.example.citaslavadero.api

import android.util.Log
import com.example.citaslavadero.BuildConfig
import com.google.gson.GsonBuilder
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

/**
 * Cliente Retrofit de la API de Lavadero Sepúlveda.
 * La URL sale de BuildConfig.API_BASE_URL (ver app/build.gradle.kts).
 */
object RetrofitClient {

    private const val TIMEOUT = 20L
    private const val TAG = "RetrofitClient"

    private var serverUrl = normalizar(BuildConfig.API_BASE_URL)

    // Solo en depuración: el cuerpo de las peticiones lleva datos personales.
    private val loggingInterceptor = HttpLoggingInterceptor().apply {
        level = if (BuildConfig.DEBUG) HttpLoggingInterceptor.Level.BODY else HttpLoggingInterceptor.Level.NONE
    }

    private val okHttpClient = OkHttpClient.Builder()
        .connectTimeout(TIMEOUT, TimeUnit.SECONDS)
        .readTimeout(TIMEOUT, TimeUnit.SECONDS)
        .writeTimeout(TIMEOUT, TimeUnit.SECONDS)
        .addInterceptor(loggingInterceptor)
        .build()

    private val gson = GsonBuilder().create()

    private var retrofit: Retrofit? = null

    fun getServerUrl(): String = serverUrl

    /** Cambia el servidor en tiempo de ejecución (útil en desarrollo). */
    fun updateServerUrl(url: String) {
        Log.d(TAG, "Servidor: '$serverUrl' → '$url'")
        serverUrl = normalizar(url)
        retrofit = null
    }

    fun useNgrok(ngrokUrl: String? = null) {
        ngrokUrl?.let { updateServerUrl(it) }
    }

    fun useProduction() {
        updateServerUrl(BuildConfig.API_BASE_URL)
    }

    fun setEnvironment(env: Environment, customUrl: String? = null) {
        when (env) {
            Environment.NGROK -> useNgrok(customUrl)
            Environment.PRODUCTION -> useProduction()
            Environment.CUSTOM -> customUrl?.let { updateServerUrl(it) }
        }
    }

    fun isUsingHttps(): Boolean = serverUrl.startsWith("https://")

    fun getCurrentDomain(): String =
        serverUrl.removePrefix("https://").removePrefix("http://").substringBefore("/")

    val apiService: LavaderoApiService
        get() {
            val instancia = retrofit ?: Retrofit.Builder()
                .baseUrl(serverUrl)
                .client(okHttpClient)
                .addConverterFactory(GsonConverterFactory.create(gson))
                .build()
                .also { retrofit = it }
            return instancia.create(LavaderoApiService::class.java)
        }

    private fun normalizar(url: String) = if (url.endsWith("/")) url else "$url/"
}

/** Entornos disponibles. */
enum class Environment {
    NGROK,      // Túnel de desarrollo
    PRODUCTION, // Servidor de producción (BuildConfig.API_BASE_URL)
    CUSTOM      // URL personalizada
}
