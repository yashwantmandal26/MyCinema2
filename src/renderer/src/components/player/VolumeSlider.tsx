import React, { useLayoutEffect, useRef } from 'react'

interface VolumeSliderProps extends Omit<React.ComponentPropsWithoutRef<'input'>, 'type' | 'min' | 'max' | 'step' | 'value' | 'onChange'> {
  max?: number
  value: number
  onValueChange: (value: number) => void
}

export default function VolumeSlider({ max = 100, value, onValueChange, ...props }: VolumeSliderProps) {
  const sliderRef = useRef<HTMLInputElement>(null)
  const volumeRef = useRef(value)

  useLayoutEffect(() => {
    volumeRef.current = value
  }, [value])

  useLayoutEffect(() => {
    const slider = sliderRef.current
    if (!slider) return

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.deltaY === 0) return
      event.preventDefault()
      event.stopPropagation()

      const percent = Math.round(volumeRef.current * 100 / max)
      const nextPercent = Math.max(0, Math.min(100, percent - Math.sign(event.deltaY) * 5))
      if (nextPercent === percent) return

      const nextVolume = nextPercent * max / 100
      volumeRef.current = nextVolume
      onValueChange(nextVolume)
    }

    // Use a non-passive listener so scrolling the slider cannot scroll the page.
    slider.addEventListener('wheel', handleWheel, { passive: false })
    return () => slider.removeEventListener('wheel', handleWheel)
  }, [max, onValueChange])

  return (
    <input
      {...props}
      ref={sliderRef}
      type="range"
      min={0}
      max={max}
      step={max / 100}
      value={value}
      onChange={(event) => {
        const nextVolume = event.currentTarget.valueAsNumber
        volumeRef.current = nextVolume
        onValueChange(nextVolume)
      }}
    />
  )
}
