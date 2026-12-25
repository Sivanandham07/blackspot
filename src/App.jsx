import { useEffect, useRef, useState } from 'react'
import { MapContainer, TileLayer, Circle, CircleMarker, Popup, useMap, useMapEvents } from 'react-leaflet'
import { createClient } from '@supabase/supabase-js'
import spots from './spots.json'
import { distance, speak } from './geo'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_KEY
const db = url?.startsWith('https://') ? createClient(url, key) : null
const SOS_NUMBER = '+910000000000' // dummy number
const route = [[13.1400, 79.9010], [13.1431, 79.9089], [13.1490, 79.9180], [13.1370, 79.9260], [13.1340, 79.9330]]
  .map(([lat, lng]) => ({ lat, lng }))

// Point that is m metres along the demo route, or null after the end
function along(m) {
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i], d = distance(a, b)
    if (m <= d) return { lat: a.lat + (b.lat - a.lat) * m / d, lng: a.lng + (b.lng - a.lng) * m / d }
    m -= d
  }
  return null
}

function Follow({ pos }) {
  const map = useMap()
  useEffect(() => { if (pos) map.panTo(pos) }, [map, pos])
  return null
}

function Tap({ onTap }) {
  useMapEvents({ click: e => onTap(e.latlng) })
  return null
}

export default function App() {
  const [mode, setMode] = useState('idle') // idle, sim, gps
  const [pos, setPos] = useState(null)
  const [simSpeed, setSimSpeed] = useState(35)
  const [gpsSpeed, setGpsSpeed] = useState(0)
  const [reports, setReports] = useState([])
  const [reporting, setReporting] = useState(false)
  const [draft, setDraft] = useState(null)
  const [note, setNote] = useState('')
  const [message, setMessage] = useState('')
  const [rain, setRain] = useState(false)
  const [force, setForce] = useState(false)
  const [hour, setHour] = useState(new Date().getHours())
  const travelled = useRef(0)
  const speedRef = useRef(simSpeed)
  const warned = useRef({})
  speedRef.current = simSpeed

  const speed = mode === 'gps' ? gpsSpeed : mode === 'sim' ? simSpeed : 0
  const night = hour >= 18 || hour < 6
  const caution = force || night || rain
  const radius = caution ? 500 : 300
  const all = [
    ...spots,
    ...reports.map(r => ({ name: 'Reported: ' + r.note, lat: r.lat, lng: r.lng, limit: 40 })),
  ]

  useEffect(() => {
    if (!db) return
    db.from('reports').select('*').order('created_at', { ascending: false }).limit(200)
      .then(({ data, error }) => error ? setMessage('Could not load reports: ' + error.message) : setReports(data))
  }, [])

  // Clock and rain check (Open-Meteo, no key needed)
  const area = pos || spots[0]
  const lat = area.lat.toFixed(1), lng = area.lng.toFixed(1)
  useEffect(() => {
    const check = () => {
      setHour(new Date().getHours())
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=precipitation`)
        .then(r => r.json())
        .then(d => setRain(d.current.precipitation > 0))
        .catch(() => setRain(false))
    }
    check()
    const id = setInterval(check, 600000)
    return () => clearInterval(id)
  }, [lat, lng])

  // Simulated ride, shown 5x faster than real time
  useEffect(() => {
    if (mode !== 'sim') return
    const id = setInterval(() => {
      travelled.current += speedRef.current / 3.6 * 0.5 * 5
      const next = along(travelled.current)
      if (next) setPos(next)
      else setMode('idle')
    }, 500)
    return () => clearInterval(id)
  }, [mode])

  // Live GPS
  useEffect(() => {
    if (mode !== 'gps') return
    let last = null
    const id = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) => {
        const p = { lat: coords.latitude, lng: coords.longitude }
        const ms = coords.speed ?? (last ? distance(last.p, p) / Math.max((timestamp - last.t) / 1000, 1) : 0)
        last = { p, t: timestamp }
        setPos(p)
        setGpsSpeed(Math.round(ms * 3.6))
        setMessage('')
      },
      e => setMessage('Location error: ' + e.message),
      { enableHighAccuracy: true },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [mode])

  // Voice warnings: speak once on entry, and again if you go over the limit
  useEffect(() => {
    if (mode === 'idle' || !pos) return
    for (const s of all) {
      const id = s.name + s.lat + s.lng
      if (distance(pos, s) > radius) { delete warned.current[id]; continue }
      const level = speed > s.limit ? 2 : 1
      if (level <= (warned.current[id] || 0)) continue
      warned.current[id] = level
      const text = level === 2
        ? `Danger! Slow down now. Speed limit ${s.limit}. Accident prone spot ahead.`
        : `Caution. Accident prone spot ahead. Speed limit ${s.limit}.`
      speak(text)
      setMessage(`${s.name}: ${text}`)
    }
  }, [pos, speed, radius, mode, reports])

  function start(next) {
    if (mode === next) return setMode('idle')
    warned.current = {}
    travelled.current = 0
    setPos(next === 'sim' ? route[0] : null)
    setMessage('')
    speak(next === 'sim' ? 'Ride started' : 'Finding your location') // unlocks voice on phones
    setMode(next)
  }

  async function save() {
    if (!db) return setMessage('Add your Supabase keys to .env first.')
    const { data, error } = await db.from('reports')
      .insert({ ...draft, note: note.trim() }).select().single()
    if (error) return setMessage('Not saved: ' + error.message)
    setReports([data, ...reports])
    setDraft(null); setNote(''); setReporting(false)
    setMessage('Report saved.')
  }

  function sos() {
    const where = pos ? `https://maps.google.com/?q=${pos.lat},${pos.lng}` : '(location not available)'
    window.location.href = `sms:${SOS_NUMBER}?body=${encodeURIComponent('SOS! I need help. My location: ' + where)}`
  }

  return (
    <main>
      <header>
        <h1>BlackSpot</h1>
        <div className="limit" aria-label="Your speed in km/h"><b>{speed}</b>km/h</div>
      </header>
      <p className="status" aria-live="assertive">
        {message || (reporting ? 'Tap the map where the black spot is.' : 'Start a ride to hear warnings.')}
      </p>
      <MapContainer center={[13.1431, 79.9170]} zoom={14} className="map">
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
        <Follow pos={pos} />
        <Tap onTap={p => reporting && setDraft({ lat: p.lat, lng: p.lng })} />
        {all.map(s => (
          <Circle key={s.name + s.lat + s.lng} center={s} radius={radius} pathOptions={{ color: '#d0021b' }}>
            <Popup>{s.name}<br />Limit {s.limit} km/h</Popup>
          </Circle>
        ))}
        {pos && <CircleMarker center={pos} radius={9} pathOptions={{ color: '#fff', fillColor: '#0057d9', fillOpacity: 1 }} />}
        {draft && <CircleMarker center={draft} radius={8} pathOptions={{ color: '#000' }} />}
      </MapContainer>
      {draft && (
        <div className="row">
          <input value={note} maxLength={80} onChange={e => setNote(e.target.value)} placeholder="What is dangerous here?" />
          <button disabled={!note.trim()} onClick={save}>Save report</button>
        </div>
      )}
      <p>
        {caution ? 'Night and rain mode: warning at 500 m' : 'Normal mode: warning at 300 m'}
        {rain && ' (rain)'}{night && ' (night)'}
      </p>
      <label><input type="checkbox" checked={force} onChange={e => setForce(e.target.checked)} /> Force night and rain mode (demo)</label>
      <label>Ride speed: {simSpeed} km/h
        <input type="range" min="10" max="80" value={simSpeed} onChange={e => setSimSpeed(+e.target.value)} />
      </label>
      <div className="buttons">
        <button onClick={() => start('sim')}>{mode === 'sim' ? 'Stop ride' : 'Simulate ride'}</button>
        <button onClick={() => start('gps')}>{mode === 'gps' ? 'Stop location' : 'Use my location'}</button>
        <button onClick={() => { setReporting(!reporting); setDraft(null); setMessage('') }}>{reporting ? 'Cancel report' : 'Report a spot'}</button>
        <button className="sos" onClick={sos}>SOS message</button>
      </div>
      <small>Spots marked “Sample” are made up. SOS opens your SMS app with a dummy number; you must press Send.</small>
    </main>
  )
}
