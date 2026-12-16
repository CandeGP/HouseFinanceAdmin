package mx.finanzas.pareja.ui.auth

import android.content.Context
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import java.security.MessageDigest
import java.util.UUID

data class GoogleToken(val idToken: String, val rawNonce: String)

/** Abre el selector de cuentas de Google. null si la persona lo cierra; lanza si no se pudo. */
suspend fun requestGoogleToken(activity: Context, webClientId: String): GoogleToken? {
    val rawNonce = UUID.randomUUID().toString()
    val hashed = MessageDigest.getInstance("SHA-256").digest(rawNonce.toByteArray()).joinToString("") { "%02x".format(it) }
    val option = GetSignInWithGoogleOption.Builder(webClientId).setNonce(hashed).build()
    return try {
        val credential = CredentialManager.create(activity)
            .getCredential(activity, GetCredentialRequest.Builder().addCredentialOption(option).build())
            .credential
        check(credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL)
        GoogleToken(GoogleIdTokenCredential.createFrom(credential.data).idToken, rawNonce)
    } catch (_: GetCredentialCancellationException) {
        null
    }
}
