package mx.finanzas.pareja.capture

import android.content.Context
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import mx.finanzas.pareja.data.NewTransaction

/**
 * Gastos registrados a mano sin conexión, en SharedPreferences privadas. Cada uno lleva su id (se genera
 * en el teléfono), así que reenviarlo nunca lo duplica: si el servidor ya lo tenía, se da por enviado.
 */
class OfflineExpenseStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val serializer = ListSerializer(NewTransaction.serializer())
    private val mutex = Mutex()

    suspend fun enqueue(tx: NewTransaction) = mutex.withLock { save(load() + tx) }

    /** Envía lo pendiente en orden; lo que falla se conserva para el siguiente intento. Devuelve cuántos se enviaron. */
    suspend fun drain(send: suspend (NewTransaction) -> Unit): Int = mutex.withLock {
        val kept = mutableListOf<NewTransaction>()
        var sent = 0
        for (tx in load()) {
            try {
                send(tx)
                sent++
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (isDuplicate(e)) sent++ else kept += tx
            }
        }
        save(kept)
        sent
    }

    // 23505 = unique_violation: el envío anterior sí llegó, solo se perdió la respuesta.
    private fun isDuplicate(e: Exception) = e.message.orEmpty().let { "23505" in it || "duplicate key" in it }

    private fun load(): List<NewTransaction> =
        runCatching { json.decodeFromString(serializer, prefs.getString(KEY, "[]").orEmpty()) }.getOrDefault(emptyList())

    private fun save(items: List<NewTransaction>) {
        prefs.edit().putString(KEY, json.encodeToString(serializer, items)).apply()
    }

    private companion object {
        const val PREFS = "offline_expenses"
        const val KEY = "items"
    }
}
