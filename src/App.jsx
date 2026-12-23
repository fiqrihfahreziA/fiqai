import { useState, useEffect, useRef } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/* PALET AKSEN */
const ACCENTS = {
  violet: { name: 'Violet', a: '#8b5cf6', b: '#3b82f6', c: '#22d3ee' },
  sunset: { name: 'Sunset', a: '#f97316', b: '#ec4899', c: '#facc15' },
  emerald: { name: 'Emerald', a: '#10b981', b: '#0ea5e9', c: '#a3e635' },
  rose: { name: 'Rose', a: '#f43f5e', b: '#a855f7', c: '#fb923c' },
  ocean: { name: 'Ocean', a: '#0ea5e9', b: '#6366f1', c: '#2dd4bf' }
}

const SUGGESTIONS = [
  {
    icon: '✧',
    tone: 'a',
    title: 'Kenali gejala',
    desc: 'Pahami gejala dan kemungkinan penyebabnya.',
    prompt: 'Apa saja penyebab demam pada orang dewasa dan bagaimana cara mengatasinya?'
  },
  {
    icon: '⌘',
    tone: 'b',
    title: 'Pola hidup sehat',
    desc: 'Tips menjaga kesehatan setiap hari.',
    prompt: 'Bagaimana cara menerapkan pola hidup sehat dalam kehidupan sehari-hari?'
  },
  {
    icon: '◷',
    tone: 'c',
    title: 'Pertolongan pertama',
    desc: 'Pelajari tindakan awal saat kondisi darurat.',
    prompt: 'Apa yang harus dilakukan sebagai pertolongan pertama saat seseorang mengalami luka ringan?'
  },
  {
    icon: '✨',
    tone: 'a',
    title: 'Nutrisi & gizi',
    desc: 'Kenali makanan bergizi dan kebutuhan tubuh.',
    prompt: 'Jelaskan panduan pola makan bergizi seimbang untuk menjaga kesehatan tubuh.'
  }
]

/* EFEK SUARA */
function useSound(enabled) {
  const ctxRef = useRef(null)

  function ctx() {
    if (!ctxRef.current) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return null
      ctxRef.current = new AC()
    }

    if (ctxRef.current.state === 'suspended') {
      ctxRef.current.resume()
    }

    return ctxRef.current
  }

  function tone(c, { from, to, start = 0, dur = 0.12, type = 'sine', vol = 0.16 }) {
    const t = c.currentTime + start
    const osc = c.createOscillator()
    const gain = c.createGain()

    osc.type = type
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + dur)

    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)

    osc.connect(gain).connect(c.destination)
    osc.start(t)
    osc.stop(t + dur + 0.02)
  }

  return {
    send() {
      if (!enabled) return
      const c = ctx()
      if (!c) return
      tone(c, { from: 420, to: 190, dur: 0.1, type: 'triangle', vol: 0.22 })
      tone(c, { from: 880, to: 660, start: 0.07, dur: 0.12, vol: 0.12 })
    },
    receive() {
      if (!enabled) return
      const c = ctx()
      if (!c) return
      tone(c, { from: 900, to: 2000, dur: 0.11, vol: 0.14 })
      tone(c, { from: 1500, to: 2600, start: 0.09, dur: 0.1, vol: 0.08 })
    },
    done() {
      if (!enabled) return
      const c = ctx()
      if (!c) return
      tone(c, { from: 1040, to: 1040, dur: 0.22, vol: 0.09 })
      tone(c, { from: 1560, to: 1560, start: 0.08, dur: 0.3, vol: 0.07 })
    },
    error() {
      if (!enabled) return
      const c = ctx()
      if (!c) return
      tone(c, { from: 220, to: 110, dur: 0.25, type: 'sawtooth', vol: 0.08 })
    },
    tick() {
      if (!enabled) return
      const c = ctx()
      if (!c) return
      tone(c, { from: 700, to: 900, dur: 0.05, vol: 0.06 })
    }
  }
}

function load(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Abaikan
  }
}

function App() {
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [theme, setTheme] = useState(() => {
    const saved = load('fiq-theme', '')
    if (saved) return saved
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  })

  const [accent, setAccent] = useState(() => load('fiq-accent', 'violet'))
  const [soundOn, setSoundOn] = useState(() => load('fiq-sound', 'on') === 'on')
  const [showPalette, setShowPalette] = useState(false)
  const [copied, setCopied] = useState(-1)

  const bottomRef = useRef(null)
  const inputRef = useRef(null)
  const sound = useSound(soundOn)

  useEffect(() => save('fiq-theme', theme), [theme])
  useEffect(() => save('fiq-accent', accent), [accent])
  useEffect(() => save('fiq-sound', soundOn ? 'on' : 'off'), [soundOn])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  const pal = ACCENTS[accent] || ACCENTS.violet

  /* KIRIM PESAN - SUDAH DIPERBAIKI UNTUK LAN */
  async function sendMessage(e) {
    e?.preventDefault()

    const text = message.trim()
    if (!text || loading) return

    const history = messages.map((item) => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.text }]
    }))

    sound.send()
    setMessages((prev) => [...prev, { role: 'user', text }])
    setMessage('')
    setLoading(true)
    setError('')

    let assistantAdded = false
    let firstChunk = true

    function append(piece) {
      setMessages((prev) => {
        const updated = [...prev]
        const last = updated.length - 1

        if (last >= 0 && updated[last]?.role === 'assistant') {
          updated[last] = {
            ...updated[last],
            text: updated[last].text + piece
          }
        }

        return updated
      })
    }

    try {
      // PENTING: gunakan IP komputer server, bukan localhost
      const response = await fetch('http://10.10.9.205:3000/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: text,
          history
        })
      })

      const contentType = response.headers.get('content-type') || ''

      // Tangani error dari backend
      if (!response.ok) {
        let errorMessage = 'Terjadi kesalahan pada server.'

        if (contentType.includes('application/json')) {
          const data = await response.json()
          errorMessage = data.error || data.message || errorMessage
        } else {
          const data = await response.text()
          if (data) errorMessage = data
        }

        throw new Error(errorMessage)
      }

      // Tangani respons JSON, misalnya pertanyaan di luar topik
      if (contentType.includes('application/json')) {
        const data = await response.json()

        if (data.allowed === false) {
          setMessages((prev) => [
            ...prev,
            {
              role: 'assistant',
              text: data.message || 'Pertanyaan tersebut di luar cakupan FiqAi.'
            }
          ])

          assistantAdded = true
          sound.receive()
          sound.done()
          return
        }

        if (data.error) {
          throw new Error(data.error)
        }

        throw new Error(data.message || 'Format respons server tidak sesuai.')
      }

      if (!response.body) {
        throw new Error('Streaming tidak tersedia.')
      }

      // Tambahkan ruang jawaban AI
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: '' }
      ])

      assistantAdded = true

      // Baca jawaban streaming
      const reader = response.body.getReader()
      const decoder = new TextDecoder()

      while (true) {
        const { value, done } = await reader.read()

        if (done) break

        const chunk = decoder.decode(value, { stream: true })

        if (chunk) {
          if (firstChunk) {
            sound.receive()
            firstChunk = false
          }

          append(chunk)
        }
      }

      const remaining = decoder.decode()
      if (remaining) append(remaining)

      sound.done()

    } catch (err) {
      console.error('FiqAi Error:', err)

      setError(err.message || 'Gagal menghubungi server FiqAi.')
      sound.error()

      if (assistantAdded) {
        setMessages((prev) => {
          const last = prev[prev.length - 1]

          if (last?.role === 'assistant' && !last.text) {
            return prev.slice(0, -1)
          }

          return prev
        })
      }

    } finally {
      setLoading(false)
      inputRef.current?.focus()
    }
  }

  function newChat() {
    if (loading) return
    setMessages([])
    setError('')
    setMessage('')
    sound.tick()
  }

  async function copyText(text, index) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(index)
      sound.tick()
      setTimeout(() => setCopied(-1), 1500)
    } catch {
      setError('Gagal menyalin teks.')
    }
  }

  const lastIndex = messages.length - 1

  return (
    <div
      className="fiq-app min-h-screen flex overflow-hidden"
      data-theme={theme}
      style={{ '--a': pal.a, '--b': pal.b, '--c': pal.c }}
    >
      <style>{`
        .fiq-app {
          --bg: #080a16; --text: #f1f2fb; --soft: #cfd2ea; --muted: #8a8fb0;
          --glass: rgba(17,20,42,.68); --border: rgba(255,255,255,.09);
          --card: rgba(255,255,255,.045); --code: #090d1c; --code-text: #bae6fd;
          --orb: .22; --shadow: rgba(0,0,0,.28);
          color: var(--text);
          background:
            radial-gradient(ellipse at 12% 8%, color-mix(in srgb, var(--a) 20%, transparent), transparent 42%),
            radial-gradient(ellipse at 88% 88%, color-mix(in srgb, var(--b) 16%, transparent), transparent 42%),
            var(--bg);
          transition: background .5s, color .3s;
          position: relative; isolation: isolate;
        }
        .fiq-app[data-theme="light"] {
          --bg: #f6f4ff; --text: #1a1b35; --soft: #34365a; --muted: #6b6f93;
          --glass: rgba(255,255,255,.72); --border: rgba(40,40,90,.10);
          --card: rgba(255,255,255,.8); --code: #1d2140; --code-text: #c7e9ff;
          --orb: .28; --shadow: rgba(60,50,120,.14);
        }

        @keyframes drift { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(50px,-40px) scale(1.18) } }
        @keyframes bob { 0%,100% { transform: translateY(0) rotate(0) } 50% { transform: translateY(-12px) rotate(3deg) } }
        @keyframes pop { 0% { opacity: 0; transform: translateY(14px) scale(.94) } 60% { transform: translateY(-2px) scale(1.01) } 100% { opacity: 1; transform: none } }
        @keyframes slideIn { from { opacity: 0; transform: translateX(-10px) } to { opacity: 1; transform: none } }
        @keyframes shimmer { to { background-position: 200% center } }
        @keyframes dot { 0%,60%,100% { transform: translateY(0); opacity: .4 } 30% { transform: translateY(-6px); opacity: 1 } }
        @keyframes blink { 50% { opacity: 0 } }
        @keyframes ring { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--a) 55%, transparent) } 100% { box-shadow: 0 0 0 14px transparent } }
        @keyframes pulse { 0%,100% { opacity: 1 } 50% { opacity: .45 } }

        .orb { position: fixed; border-radius: 50%; filter: blur(100px); pointer-events: none; z-index: -1; opacity: var(--orb); transition: background .6s; }
        .orb-1 { width: 420px; height: 420px; background: var(--a); top: -160px; left: 12%; animation: drift 13s ease-in-out infinite; }
        .orb-2 { width: 360px; height: 360px; background: var(--b); bottom: -150px; right: 4%; animation: drift 16s ease-in-out infinite reverse; }
        .orb-3 { width: 260px; height: 260px; background: var(--c); top: 42%; left: 52%; animation: drift 19s ease-in-out infinite; opacity: calc(var(--orb) * .6); }

        .glass { background: var(--glass); backdrop-filter: blur(22px); -webkit-backdrop-filter: blur(22px); border: 1px solid var(--border); }
        .txt { color: var(--text); } .soft { color: var(--soft); } .muted { color: var(--muted); }
        .grad { background: linear-gradient(135deg, var(--a), var(--b)); }
        .grad-text { background: linear-gradient(110deg, var(--a), var(--b), var(--c), var(--a)); background-size: 200% auto; -webkit-background-clip: text; background-clip: text; color: transparent; animation: shimmer 6s linear infinite; }
        .tint-a { background: color-mix(in srgb, var(--a) 16%, transparent); color: var(--a); }
        .tint-b { background: color-mix(in srgb, var(--b) 16%, transparent); color: var(--b); }
        .tint-c { background: color-mix(in srgb, var(--c) 20%, transparent); color: var(--c); }
        .pop { animation: pop .5s cubic-bezier(.2,.9,.3,1.2) both; }
        .slide-in { animation: slideIn .35s ease both; }
        .bob { animation: bob 5s ease-in-out infinite; }
        .ring { animation: ring 1.6s ease-out infinite; }
        .btn { transition: transform .2s, background .3s, border-color .3s, box-shadow .3s; }
        .btn:hover { transform: translateY(-2px); }
        .btn:active { transform: scale(.94); }
        .card { background: var(--card); border: 1px solid var(--border); transition: transform .3s, border-color .3s, box-shadow .3s; }
        .card:hover { transform: translateY(-4px); border-color: var(--a); box-shadow: 0 14px 34px var(--shadow); }

        .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--a); animation: dot 1.1s infinite; }
        .dot:nth-child(2) { animation-delay: .15s; background: var(--b); }
        .dot:nth-child(3) { animation-delay: .3s; background: var(--c); }

        .scroll::-webkit-scrollbar { width: 5px; }
        .scroll::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--a) 35%, transparent); border-radius: 20px; }

        .md { overflow-wrap: anywhere; line-height: 1.8; color: var(--soft); }
        .md h1,.md h2,.md h3 { color: var(--text); font-weight: 700; line-height: 1.35; margin: 1.4rem 0 .7rem; }
        .md h1 { font-size: 1.5rem } .md h2 { font-size: 1.3rem } .md h3 { font-size: 1.1rem }
        .md p { margin-bottom: .85rem }
        .md strong { color: var(--a); font-weight: 700 }
        .md ul { list-style: disc; padding-left: 1.5rem; margin: .7rem 0 1rem }
        .md ol { list-style: decimal; padding-left: 1.5rem; margin: .7rem 0 1rem }
        .md li { margin-bottom: .4rem; padding-left: .25rem } .md li::marker { color: var(--b) }
        .md blockquote { border-left: 3px solid var(--a); padding: .5rem 1rem; margin: 1rem 0; background: color-mix(in srgb, var(--a) 9%, transparent); border-radius: 0 10px 10px 0 }
        .md table { width: 100%; border-collapse: collapse; margin: 1rem 0; display: block; overflow-x: auto }
        .md th,.md td { border: 1px solid var(--border); padding: .6rem .8rem; text-align: left }
        .md th { background: color-mix(in srgb, var(--a) 14%, transparent); color: var(--text) }
        .md :not(pre) > code { background: color-mix(in srgb, var(--b) 15%, transparent); color: var(--b); padding: .2rem .4rem; border-radius: 5px; font-size: .9em }
        .md pre { background: var(--code); border: 1px solid var(--border); border-radius: 12px; padding: 1rem; margin: 1rem 0; overflow-x: auto }
        .md pre code { color: var(--code-text); font-size: .88rem; white-space: pre; background: none; padding: 0 }
        .md a { color: var(--b); text-decoration: underline }
        .md hr { border-color: var(--border); margin: 1.5rem 0 }
        .md > :last-child { margin-bottom: 0 }
        .streaming > :last-child::after { content: ''; display: inline-block; width: 8px; height: 1.05em; margin-left: 3px; vertical-align: text-bottom; border-radius: 2px; background: var(--a); animation: blink .8s steps(2) infinite }

        .field::placeholder { color: var(--muted) }
        .swatch { transition: transform .2s, box-shadow .2s }
        .swatch:hover { transform: scale(1.2) }
      `}</style>

      <div className="orb orb-1" />
      <div className="orb orb-2" />
      <div className="orb orb-3" />

      {/* SIDEBAR */}
      <aside className="hidden md:flex w-72 flex-col glass border-y-0 border-l-0 p-6 relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl grad flex items-center justify-center text-2xl text-white shadow-lg" style={{ boxShadow: '0 8px 22px color-mix(in srgb, var(--a) 40%, transparent)' }}>
            ✦
          </div>
          <div>
            <h1 className="text-2xl font-black grad-text">FiqAi</h1>
            <p className="text-[11px] muted">Intelligence reimagined</p>
          </div>
        </div>

        <button onClick={newChat} disabled={loading} className="btn mt-12 w-full flex items-center gap-3 p-4 rounded-2xl grad text-white disabled:opacity-40" style={{ boxShadow: '0 10px 26px color-mix(in srgb, var(--a) 32%, transparent)' }}>
          <span className="text-xl">＋</span>
          <span className="font-semibold text-sm">Percakapan Baru</span>
        </button>

        <div className="mt-10">
          <p className="text-xs font-semibold muted mb-4">Workspace</p>
          <div className="card flex items-center gap-3 p-3 rounded-xl">
            <span className="tint-a w-8 h-8 rounded-lg flex items-center justify-center">◈</span>
            <span className="text-sm soft">Percakapan saya</span>
            <span className="ml-auto text-xs muted">{messages.length}</span>
          </div>
        </div>

        <div className="mt-auto">
          <div className="card rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <span style={{ color: 'var(--c)' }}>✧</span>
              <span className="text-sm font-semibold txt">FiqAi Assistant</span>
            </div>
            <p className="text-xs muted leading-relaxed">Teman kreatif untuk ide, ilmu, dan produktivitas.</p>
          </div>
          <div className="flex justify-between items-center mt-5 text-[11px] muted">
            <span>FiqAi v2.1</span>
            <span>© 2026</span>
          </div>
        </div>
      </aside>

      {/* MAIN */}
      <main className="relative z-10 flex-1 min-w-0 flex flex-col h-screen">
        {/* HEADER */}
        <header className="glass border-x-0 border-t-0 px-4 md:px-10 py-3 md:py-4 flex items-center justify-between gap-3 relative">
          <div className="min-w-0">
            <h2 className="font-semibold text-sm md:text-base txt">AI Workspace</h2>
            <p className="text-xs muted mt-0.5 truncate">Sedikit kecerdasan, banyak kemungkinan.</p>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={newChat} disabled={loading} className="btn md:hidden w-10 h-10 rounded-xl card flex items-center justify-center txt disabled:opacity-40" aria-label="Percakapan baru">＋</button>

            <button onClick={() => { setShowPalette((v) => !v); sound.tick() }} className="btn w-10 h-10 rounded-xl card flex items-center justify-center" aria-label="Pilih warna" title="Warna aksen">
              <span className="w-5 h-5 rounded-full grad" />
            </button>

            <button onClick={() => setSoundOn((v) => !v)} className="btn w-10 h-10 rounded-xl card flex items-center justify-center txt" aria-label="Suara" title={soundOn ? 'Matikan suara' : 'Nyalakan suara'}>
              {soundOn ? '🔊' : '🔇'}
            </button>

            <button onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))} className="btn w-10 h-10 rounded-xl card flex items-center justify-center txt" aria-label="Mode gelap/terang" title={theme === 'dark' ? 'Mode terang' : 'Mode gelap'}>
              {theme === 'dark' ? '☀️' : '🌙'}
            </button>

            <div className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-full" style={{ background: 'rgba(52,211,153,.12)', border: '1px solid rgba(52,211,153,.25)' }}>
              <span className="w-2 h-2 rounded-full" style={{ background: '#34d399', boxShadow: '0 0 10px #34d399', animation: 'pulse 2s infinite' }} />
              <span className="text-[11px] font-medium" style={{ color: '#10b981' }}>Online</span>
            </div>
          </div>

          {showPalette && (
            <div className="glass pop absolute right-4 md:right-10 top-full mt-2 rounded-2xl p-3 flex gap-3 z-30" style={{ boxShadow: '0 16px 40px var(--shadow)' }}>
              {Object.entries(ACCENTS).map(([key, p]) => (
                <button key={key} onClick={() => { setAccent(key); sound.tick() }} className="swatch w-8 h-8 rounded-full" title={p.name} aria-label={p.name} style={{ background: `linear-gradient(135deg, ${p.a}, ${p.b})`, boxShadow: accent === key ? `0 0 0 3px var(--bg), 0 0 0 5px ${p.a}` : 'none' }} />
              ))}
            </div>
          )}
        </header>

        {/* CHAT */}
        <section className="flex-1 overflow-y-auto scroll px-4 md:px-10" onClick={() => setShowPalette(false)}>
          <div className="max-w-4xl mx-auto py-8 md:py-12">
            {messages.length === 0 && (
              <div className="text-center pt-6 md:pt-12 pop">
                <div className="relative w-24 h-24 mx-auto mb-8 bob">
                  <div className="absolute inset-0 rounded-[30px] grad blur-2xl opacity-50" />
                  <div className="relative w-full h-full rounded-[30px] grad flex items-center justify-center text-5xl text-white border border-white/30">✦</div>
                </div>

                <p className="text-sm muted mb-4">Selamat datang di ruang AI-mu</p>

                <h1 className="text-4xl md:text-6xl font-black tracking-tight leading-tight txt">
                  Berpikir melampaui
                  <br />
                  <span className="grad-text">yang biasa.</span>
                </h1>

                <p className="max-w-md mx-auto muted mt-6 leading-relaxed text-sm md:text-base">
                  Halo! Aku FiqAi. Siap menemani kamu belajar, berkarya, mencari ide, dan menyelesaikan berbagai hal.
                </p>

                <div className="grid sm:grid-cols-2 gap-3 max-w-2xl mx-auto mt-12 text-left">
                  {SUGGESTIONS.map((s, i) => (
                    <button key={s.title} onClick={() => { setMessage(s.prompt); sound.tick(); inputRef.current?.focus() }} className="card p-5 rounded-2xl pop" style={{ animationDelay: `${0.15 + i * 0.08}s` }}>
                      <div className={`tint-${s.tone} w-10 h-10 rounded-xl flex items-center justify-center text-xl mb-4`}>{s.icon}</div>
                      <h3 className="font-semibold text-sm txt">{s.title}</h3>
                      <p className="text-xs muted mt-2 leading-relaxed">{s.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-7">
              {messages.map((item, index) => {
                const isUser = item.role === 'user'
                const streaming = loading && index === lastIndex && !isUser

                return (
                  <div key={index} className={`flex gap-3 md:gap-4 pop ${isUser ? 'justify-end' : 'justify-start'}`}>
                    {!isUser && (
                      <div className="w-9 h-9 shrink-0 rounded-xl grad flex items-center justify-center text-white shadow-lg">✦</div>
                    )}

                    <div className="min-w-0 max-w-[88%] md:max-w-[82%] group">
                      <div className={`rounded-2xl p-4 md:p-5 ${isUser ? 'grad text-white rounded-tr-sm' : 'glass rounded-tl-sm'}`} style={{ boxShadow: '0 8px 30px var(--shadow)' }}>
                        {!isUser ? (
                          <div className={`md text-sm md:text-[15px] ${streaming ? 'streaming' : ''}`}>
                            {item.text ? (
                              <ReactMarkdown
                                remarkPlugins={[remarkGfm]}
                                components={{
                                  a: ({ children, href }) => (
                                    <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
                                  )
                                }}
                              >
                                {item.text}
                              </ReactMarkdown>
                            ) : (
                              <div className="flex items-center gap-2 py-2">
                                <span className="dot" /><span className="dot" /><span className="dot" />
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="text-sm md:text-[15px] leading-relaxed whitespace-pre-wrap">{item.text}</p>
                        )}
                      </div>

                      {!isUser && item.text && !streaming && (
                        <button onClick={() => copyText(item.text, index)} className="btn mt-2 ml-1 text-xs muted opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity">
                          {copied === index ? '✓ Tersalin' : '⧉ Salin'}
                        </button>
                      )}
                    </div>

                    {isUser && (
                      <div className="w-9 h-9 shrink-0 rounded-xl card flex items-center justify-center text-xs font-semibold txt">Kamu</div>
                    )}
                  </div>
                )
              })}

              {loading && messages[messages.length - 1]?.role !== 'assistant' && (
                <div className="flex items-center gap-3 slide-in">
                  <div className="w-9 h-9 rounded-xl grad flex items-center justify-center text-white ring">✦</div>
                  <div className="glass rounded-2xl rounded-tl-sm px-5 py-4 flex items-center gap-2">
                    <span className="dot" /><span className="dot" /><span className="dot" />
                    <span className="text-xs muted ml-2">FiqAi sedang berpikir…</span>
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div className="mt-6 p-4 rounded-2xl text-sm pop" style={{ background: 'rgba(239,68,68,.1)', border: '1px solid rgba(239,68,68,.3)', color: '#ef4444' }}>
                <span className="font-semibold">Oops!</span> {error}
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </section>

        {/* INPUT */}
        <footer className="px-4 md:px-10 pt-3 pb-5">
          <div className="max-w-4xl mx-auto">
            <form onSubmit={sendMessage} className="glass rounded-[22px] p-2 flex items-center gap-2 transition-all duration-300" style={{ boxShadow: '0 10px 34px var(--shadow)' }}>
              <div className="tint-a w-10 h-10 shrink-0 rounded-xl flex items-center justify-center">✧</div>

              <input
                ref={inputRef}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tanyakan apa saja kepada FiqAi..."
                disabled={loading}
                className="field flex-1 min-w-0 bg-transparent outline-none text-sm txt py-3 disabled:opacity-50"
              />

              <button type="submit" disabled={loading || !message.trim()} className={`btn w-11 h-11 shrink-0 rounded-xl grad text-white flex items-center justify-center text-xl disabled:opacity-30 disabled:grayscale ${message.trim() && !loading ? 'ring' : ''}`} aria-label="Kirim pesan">
                ↑
              </button>
            </form>

            <div className="flex items-center justify-center gap-2 mt-3 text-[10px] md:text-xs muted">
              <span>✦</span>
              <span>FiqAi bisa salah. Periksa kembali informasi penting.</span>
            </div>
          </div>
        </footer>
      </main>
    </div>
  )
}

export default App
