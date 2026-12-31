package vn.khongdan.salesrepair.ui

import android.content.Context
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.util.AttributeSet
import android.widget.FrameLayout
import androidx.annotation.ColorInt
import androidx.core.content.ContextCompat
import vn.khongdan.salesrepair.R

/**
 * Container Hero Status Banner theo Workshop Studio (V1.0.2):
 * Vẽ trực tiếp lưới kỹ thuật 24dp, vầng sáng radial đổi màu theo trạng thái và đường viền
 * sáng mảnh phía trên ngay trên chính FrameLayout (`setWillNotDraw(false)`), đảm bảo chiều cao
 * thẻ luôn ôm khít đúng nội dung (`wrap_content`), không bao giờ kéo giãn đẩy nút bấm xuống dưới.
 */
class BannerCardLayout @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : FrameLayout(context, attrs, defStyleAttr) {

    private val density = resources.displayMetrics.density
    private val gridSpacingPx = density * 24f

    private val gridPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        strokeWidth = density * 1f
        color = ContextCompat.getColor(context, R.color.ws_banner_grid)
    }

    private val primaryGlowPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val secondaryGlowPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val topSheenPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        strokeWidth = density * 1f
    }

    @ColorInt
    private var glowColor: Int = ContextCompat.getColor(context, R.color.ws_banner_glow_primary)

    @ColorInt
    private var ambientColor: Int = ContextCompat.getColor(context, R.color.ws_banner_glow_ambient)

    init {
        setWillNotDraw(false)
    }

    fun setGlowColor(@ColorInt color: Int) {
        if (glowColor == color) return
        glowColor = color
        rebuildShaders(width, height)
        invalidate()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        rebuildShaders(w, h)
    }

    private fun rebuildShaders(w: Int, h: Int) {
        if (w <= 0 || h <= 0) return
        val topRadius = maxOf(w * 0.72f, h * 0.85f)
        primaryGlowPaint.shader = RadialGradient(
            w * 0.5f,
            -h * 0.08f,
            topRadius,
            intArrayOf(glowColor, 0x00000000),
            floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP
        )

        val cornerRadius = maxOf(w, h) * 0.55f
        secondaryGlowPaint.shader = RadialGradient(
            w * 0.92f,
            h * 1.05f,
            cornerRadius,
            intArrayOf(ambientColor, 0x00000000),
            floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP
        )

        val sheenColor = ContextCompat.getColor(context, R.color.ws_card_sheen)
        topSheenPaint.shader = LinearGradient(
            0f,
            0f,
            w.toFloat(),
            0f,
            intArrayOf(0x00000000, sheenColor, 0x00000000),
            floatArrayOf(0.08f, 0.5f, 0.92f),
            Shader.TileMode.CLAMP
        )
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        // 1. Vầng sáng trạng thái + ánh nền phụ góc dưới
        canvas.drawRect(0f, 0f, w, h, primaryGlowPaint)
        canvas.drawRect(0f, 0f, w, h, secondaryGlowPaint)

        // 2. Lưới kỹ thuật mảnh 24dp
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

        // 3. Viền sáng specular mảnh ở cạnh trên thẻ
        canvas.drawLine(0f, density * 0.5f, w, density * 0.5f, topSheenPaint)
    }
}
