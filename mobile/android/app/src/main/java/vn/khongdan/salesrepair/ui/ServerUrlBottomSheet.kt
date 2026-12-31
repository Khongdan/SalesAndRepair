package vn.khongdan.salesrepair.ui

import android.content.Context
import android.graphics.Color
import android.view.LayoutInflater
import android.view.View
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.updatePadding
import androidx.core.widget.doAfterTextChanged
import com.google.android.material.bottomsheet.BottomSheetDialog
import vn.khongdan.salesrepair.BuildConfig
import vn.khongdan.salesrepair.core.ServerUrlPolicy
import vn.khongdan.salesrepair.core.ServerUrlValidation
import vn.khongdan.salesrepair.databinding.DialogServerUrlBinding
import java.util.Locale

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

        val baseBottomPadding = binding.serverSheetRoot.paddingBottom
        ViewCompat.setOnApplyWindowInsetsListener(binding.serverSheetRoot) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            view.updatePadding(bottom = baseBottomPadding + bars.bottom)
            insets
        }

        dialog.setOnShowListener {
            val sheet = dialog.findViewById<View>(com.google.android.material.R.id.design_bottom_sheet)
            sheet?.setBackgroundColor(Color.TRANSPARENT)
        }

        binding.serverUrlEditText.setText(currentUrl)
        binding.serverUrlEditText.setSelection(currentUrl.length)

        val updateCleartextHint: (String) -> Unit = { text ->
            val trimmed = text.trim().lowercase(Locale.ROOT)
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
