'use client'

import { useEffect, useRef } from 'react'

const LHR = { lat: 51.477, lng: -0.461 }
const YYZ = { lat: 43.677, lng: -79.630 }

const UK_FLAG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 30">
  <clipPath id="uk"><rect width="60" height="30"/></clipPath>
  <g clip-path="url(#uk)">
    <rect width="60" height="30" fill="#012169"/>
    <path d="M0 0 L60 30 M60 0 L0 30" stroke="#fff" stroke-width="8"/>
    <path d="M0 0 L60 30 M60 0 L0 30" stroke="#C8102E" stroke-width="4"/>
    <path d="M30 0 V30 M0 15 H60" stroke="#fff" stroke-width="14"/>
    <path d="M30 0 V30 M0 15 H60" stroke="#C8102E" stroke-width="8"/>
  </g>
  <rect width="60" height="30" fill="none" stroke="#0f172a" stroke-width="1"/>
</svg>`

const CA_FLAG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480">
  <path fill="#fff" d="M150.1 0h339.7v480H150.1z"/>
  <path fill="#d52b1e" d="M-19.7 0h169.8v480H-19.7zm509.5 0h169.8v480H489.9zM201 232l-13.3 4.4 61.4 54c4.7 13.7-1.6 17.8-5.6 25l66.6-8.4-1.6 67 13.9-.3-3.1-66.6 66.7 8c-4.1-8.7-9.4-13.2-4-27.2l61.3-51-10.7-4c-8.8-6.8 3.8-32.6 5.6-48.9 0 0-35.7 12.3-38 5.6l-9.2-17.5-32.6 35.8c-3.5.9-5.2-.5-5.9-3.5l15.4-78.2-23.5 12.6c-2.1 1-4.4.4-5.3-1.9l-23.2-49.8-23.2 49.8c-.9 2.3-3.2 2.9-5.3 1.9l-23.5-12.6 15.4 78.2c-.7 3-2.4 4.4-5.9 3.5l-32.6-35.8-9.2 17.5c-2.3 6.7-38-5.6-38-5.6 1.8 16.3 14.4 42.1 5.6 48.9z"/>
  <rect width="640" height="480" fill="none" stroke="#1c1c1e" stroke-width="8"/>
</svg>`

function flagSrc(svg: string) {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}

// Tabler Icons filled plane (MIT), nose pointing up.
// https://github.com/tabler/tabler-icons/blob/main/icons/filled/plane.svg
const PLANE_PATH =
  'M12.868 2.504l3.712 6.496h3.42a3 3 0 0 1 0 6h-3.42l-3.712 6.496a1 1 0 0 1 -.868 .504h-3a1 1 0 0 1 -.962 -1.275l1.636 -5.725h-2.26l-1.707 1.707a1 1 0 0 1 -.707 .293h-3a1 1 0 0 1 -.894 -1.447l1.776 -3.553l-1.776 -3.553a1 1 0 0 1 .894 -1.447h3a1 1 0 0 1 .707 .293l1.707 1.707h2.26l-1.636 -5.725a1 1 0 0 1 .962 -1.275h3a1 1 0 0 1 .868 .504'

// Great-circle SLERP: returns [lat, lng] at fraction t along the arc
function gcPoint(t: number): [number, number] {
  const toRad = (d: number) => (d * Math.PI) / 180
  const toDeg = (r: number) => (r * 180) / Math.PI
  const φ1 = toRad(LHR.lat), λ1 = toRad(LHR.lng)
  const φ2 = toRad(YYZ.lat), λ2 = toRad(YYZ.lng)
  const d = Math.acos(
    Math.max(
      -1,
      Math.min(1, Math.sin(φ1) * Math.sin(φ2) + Math.cos(φ1) * Math.cos(φ2) * Math.cos(λ2 - λ1))
    )
  )
  if (d < 0.001) return [LHR.lat, LHR.lng]
  const A = Math.sin((1 - t) * d) / Math.sin(d)
  const B = Math.sin(t * d) / Math.sin(d)
  const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2)
  const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2)
  const z = A * Math.sin(φ1) + B * Math.sin(φ2)
  return [toDeg(Math.atan2(z, Math.sqrt(x * x + y * y))), toDeg(Math.atan2(y, x))]
}

export default function WorldGlobe() {
  const divRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<any>(null)

  useEffect(() => {
    if (!divRef.current) return

    let disposed = false
    let inView = false
    let startFlight: (() => void) | null = null
    let resetFlight: (() => void) | null = null
    const el = divRef.current
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) startFlight?.()
        else {
          inView = false
          resetFlight?.()
        }
      },
      { threshold: 0.35 }
    )
    observer.observe(el)

    const init = async () => {
      const am5 = await import('@amcharts/amcharts5')
      const am5map = await import('@amcharts/amcharts5/map')
      const worldLow = (await import('@amcharts/amcharts5-geodata/worldLow')).default

      if (disposed) return

      const root = am5.Root.new(el)
      rootRef.current = root

      const chart = root.container.children.push(
        am5map.MapChart.new(root, {
          panX: 'none',
          panY: 'none',
          projection: am5map.geoOrthographic(),
          paddingBottom: 20,
          paddingTop: 20,
          paddingLeft: 20,
          paddingRight: 20,
          wheelY: 'none',
          // Fixed North Atlantic view, with both ends of the route in frame.
          rotationX: 40,
          rotationY: -48,
          zoomLevel: 1,
        })
      )

      const bgSeries = chart.series.push(am5map.MapPolygonSeries.new(root, {}))
      bgSeries.mapPolygons.template.setAll({ fill: am5.color(0x0d1f3a), strokeOpacity: 0 })
      bgSeries.data.push({ geometry: am5map.getGeoRectangle(90, 180, -90, -180) })

      const graticule = chart.series.push(am5map.GraticuleSeries.new(root, {}))
      graticule.mapLines.template.setAll({
        stroke: am5.color(0x7dd3fc),
        strokeOpacity: 0.07,
        strokeWidth: 0.6,
      })

      const polygonSeries = chart.series.push(
        am5map.MapPolygonSeries.new(root, { geoJSON: worldLow, exclude: ['AQ'] })
      )
      polygonSeries.mapPolygons.template.setAll({
        fill: am5.color(0x1a3a5c),
        stroke: am5.color(0x7dd3fc),
        strokeWidth: 0.4,
        strokeOpacity: 0.22,
        interactive: false,
      })

      const arc: [number, number][] = []
      for (let i = 0; i <= 80; i++) {
        const [lat, lng] = gcPoint(i / 80)
        arc.push([lng, lat])
      }

      const lineSeries = chart.series.push(am5map.MapLineSeries.new(root, {}))
      lineSeries.mapLines.template.setAll({
        stroke: am5.color(0x7dd3fc),
        strokeWidth: 1.4,
        strokeOpacity: 0.7,
        strokeDasharray: [5, 5],
      })
      const lineDataItem = lineSeries.pushDataItem({
        geometry: { type: 'LineString', coordinates: arc },
      })

      const markerSeries = chart.series.push(am5map.MapPointSeries.new(root, {}))
      markerSeries.bullets.push((_root, _series, dataItem) => {
        const flag = (dataItem.dataContext as { flag?: string } | undefined)?.flag
        const container = am5.Container.new(root, {})
        container.children.push(
          am5.Circle.new(root, { radius: 5.5, fill: am5.color(0x7dd3fc), opacity: 0.18 })
        )
        container.children.push(am5.Circle.new(root, { radius: 2.4, fill: am5.color(0x7dd3fc) }))
        if (flag) {
          container.children.push(
            am5.Picture.new(root, {
              width: flag === CA_FLAG ? 24 : 28,
              height: flag === CA_FLAG ? 18 : 14,
              centerX: am5.p50,
              centerY: am5.p100,
              dy: -8,
              src: flagSrc(flag),
            })
          )
        }
        return am5.Bullet.new(root, { sprite: container })
      })
      markerSeries.data.push({
        flag: UK_FLAG,
        geometry: { type: 'Point', coordinates: [LHR.lng, LHR.lat] },
      })
      markerSeries.data.push({
        flag: CA_FLAG,
        geometry: { type: 'Point', coordinates: [YYZ.lng, YYZ.lat] },
      })

      const planeSeries = chart.series.push(am5map.MapPointSeries.new(root, {}))
      planeSeries.bullets.push(() => {
        const container = am5.Container.new(root, {})
        // Rendered plane points right at rotation 0, so autoRotate can follow the route directly.
        container.children.push(
          am5.Graphics.new(root, {
            svgPath: PLANE_PATH,
            scale: 1.15,
            centerX: am5.p50,
            centerY: am5.p50,
            fill: am5.color(0xe0f2fe),
          })
        )
        return am5.Bullet.new(root, { sprite: container })
      })
      const planeItem = planeSeries.pushDataItem({
        lineDataItem,
        positionOnLine: reduced ? 0.42 : 0,
        autoRotate: true,
        autoRotateAngle: 0,
      })

      let flight: { stop: () => void } | null = null

      resetFlight = () => {
        flight?.stop()
        flight = null
        planeItem.set('positionOnLine', 0)
      }

      startFlight = () => {
        if (disposed || inView) return
        inView = true
        resetFlight?.()
        if (reduced) {
          planeItem.set('positionOnLine', 1)
          return
        }
        flight = planeItem.animate({
          key: 'positionOnLine',
          from: 0,
          to: 1,
          duration: 7000,
          easing: am5.ease.inOut(am5.ease.cubic),
        })
      }

      const rect = el.getBoundingClientRect()
      const visibleHeight = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0)
      if (rect.height > 0 && visibleHeight / rect.height >= 0.35) startFlight()
    }

    init()

    return () => {
      disposed = true
      observer.disconnect()
      rootRef.current?.dispose()
      rootRef.current = null
    }
  }, [])

  return (
    <div className="relative h-full w-full">
      <div ref={divRef} className="absolute inset-0" />
    </div>
  )
}
