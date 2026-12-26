package com.dzone.marketplace

import android.content.Context
import android.util.AttributeSet
import android.view.MotionEvent
import android.view.ViewConfiguration
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import kotlin.math.abs

/**
 * SwipeRefreshLayout tuned for modern web storefronts with horizontal carousels,
 * product photo sliders, maps, and slide-over modals/drawers.
 */
class SmartSwipeRefreshLayout @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : SwipeRefreshLayout(context, attrs) {

    private val touchSlop = ViewConfiguration.get(context).scaledTouchSlop
    private var startX = 0f
    private var startY = 0f
    private var horizontalDrag = false

    @Volatile
    var overlayBlocked: Boolean = false

    override fun onInterceptTouchEvent(event: MotionEvent): Boolean {
        if (overlayBlocked) return false

        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                startX = event.x
                startY = event.y
                horizontalDrag = false
            }
            MotionEvent.ACTION_MOVE -> {
                if (horizontalDrag) return false
                val dx = abs(event.x - startX)
                val dy = abs(event.y - startY)
                // Yield immediately to horizontal swipes (category strips, photo carousels)
                if (dx > touchSlop && dx > dy * 0.85f) {
                    horizontalDrag = true
                    return false
                }
                // Only engage pull-to-refresh on a clear downward gesture
                if (event.y - startY < touchSlop) {
                    return false
                }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                horizontalDrag = false
            }
        }
        return super.onInterceptTouchEvent(event)
    }
}
