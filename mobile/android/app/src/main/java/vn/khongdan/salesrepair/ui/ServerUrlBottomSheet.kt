package vn.khongdan.salesrepair.ui

import android.content.Context
import android.view.LayoutInflater
import android.view.View
import androidx.core.widget.doAfterTextChanged
import com.google.android.material.bottomsheet.BottomSheetDialog
import vn.khongdan.salesrepair.BuildConfig
import vn.khongdan.salesrepair.core.ServerUrlPolicy
import vn.khongdan.salesrepair.core.ServerUrlValidation
import vn.khongdan.salesrepair.databinding.DialogServerUrlBinding

object ServerUrlBottomSheet {

    fun show(
        context: Context,
        currentUrl: String,
        onSave: (normalizedUrl: String) -> Unit,
        onReset: () -> Unit
    ) {
        val dialog = BottomSheetDialog(context)
        val binding = DialogServerUrlBinding.inflate(LayoutInflater.from(context))
        dialog.setContentView(binding.root)

        binding.serverUrlEditText.setText(currentUrl)
        binding.serverUrlEditText.setSelection(currentUrl.length)

        val updateCleartextHint: (String) -> Unit = { text ->
            val trimmed = text.trim().lowercase()
            val showWarn = BuildConfig.ALLOW_CLEARTEXT_HTTP && trimmed.startsWith("http://")
            binding.cleartextWarningText.visibility = if (showWarn) View.VISIBLE else View.GONE
        }
        updateCleartextHint(currentUrl)

        binding.serverUrlEditText.doAfterTextChanged { editable ->
            binding.serverUrlInputLayout.error = null
            updateCleartextHint(editable?.toString().orEmpty())
        }

        binding.saveServerUrlButton.setOnClickListener {
            val raw = binding.serverUrlEditText.text?.toString().orEmpty()
            when (val result = ServerUrlPolicy.normalizeAndValidate(raw, BuildConfig.ALLOW_CLEARTEXT_HTTP)) {
                is ServerUrlValidation.Valid -> {
                    dialog.dismiss()
                    onSave(result.normalizedUrl)
                }
                is ServerUrlValidation.Invalid -> {
                    binding.serverUrlInputLayout.error = result.reason
                }
            }
        }

        binding.resetServerUrlButton.setOnClickListener {
            dialog.dismiss()
            onReset()
        }

        dialog.show()
    }
}
