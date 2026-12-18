package mx.finanzas.pareja.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SearchHistoryTest {
    @Test
    fun `la busqueda nueva va primero y repetirla no la duplica`() {
        assertEquals(listOf("Uber", "café"), pushHistory(listOf("uber", "café"), "Uber"))
        assertEquals(listOf("súper"), pushHistory(emptyList(), "  súper  "))
        assertEquals(listOf("a"), pushHistory(listOf("a"), "   "))
    }

    @Test
    fun `el historial guarda como maximo cuatro busquedas`() {
        assertEquals(listOf("e", "d", "c", "b"), pushHistory(listOf("d", "c", "b", "a"), "e"))
    }

    @Test
    fun `borrar quita solo esa busqueda`() {
        assertEquals(listOf("a", "c"), removeHistory(listOf("a", "b", "c"), "b"))
    }

    @Test
    fun `sugiere primero los comercios mas repetidos y completa con ideas`() {
        val out = searchSuggestions(listOf("Oxxo", "oxxo", "Netflix", "OXXO", "Netflix", "Taquería"), 4)
        assertEquals(listOf("Oxxo", "Netflix", "Taquería"), out.take(3))
        assertEquals(4, out.size)
        assertTrue(out[3] in DEFAULT_IDEAS)
    }

    @Test
    fun `sin gastos solo salen las ideas generales`() {
        assertEquals(DEFAULT_IDEAS, searchSuggestions(emptyList()))
    }
}
