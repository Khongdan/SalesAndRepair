package vn.khongdan.salesrepair.ui

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.util.AttributeSet
import android.view.View
import androidx.annotation.ColorInt
import androidx.core.content.ContextCompat
import vn.khongdan.salesrepair.R

/**
 * Nền Hero Status Banner theo Workshop Studio:
 * - Lưới kỹ thuật mảnh 24dp (--banner-grid-line)
 * - Vầng sáng radial góc trên đổi màu theo trạng thái (Teal / Amber / Rose)
 */
class BannerBackdropView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : View(context, attrs, defStyleAttr) {

    private val gridPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        strokeWidth = resources.displayMetrics.density * 1f
        color = ContextCompat.getColor(context, R.color.ws_banner_grid)
    }

    private val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val gridSpacingPx = resources.displayMetrics.density * 24f

    @ColorInt
    private var glowColor: Int = ContextCompat.getColor(context, R.color.ws_banner_glow_primary)

    fun setGlowColor(@ColorInt color: Int) {
        if (glowColor == color) return
        glowColor = color
        rebuildShader(width, height)
        invalidate()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        rebuildShader(w, h)
    }

    private fun rebuildShader(w: Int, h: Int) {
        if (w <= 0 || h <= 0) return
        val radius = maxOf(w, h) * 0.85f
        glowPaint.shader = RadialGradient(
            w * 0.5f,
            0f,
            radius,
            intArrayOf(glowColor, 0x00000000),
            floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP
        )
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        // Vẽ vầng sáng trạng thái
        canvas.drawRect(0f, 0f, w, h, glowPaint)

        // Vẽ lưới kỹ thuật 24dp
        var x = gridSpacingPx
        while (x < w) {
            canvas.drawLine(x, 0f, x, h, gridPaint)
            x += gridSpacingPx
        }
        var y = gridSpacingPx
        while (y < h) {
            canvas.drawLine(0f, y, w, y, gridPaint)
            y += gridSpacingPx
        }
    }
}
