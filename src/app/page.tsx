'use client'

import { useState, useRef, useCallback } from 'react'

type Message = {
  role: 'user' | 'assistant'
  content: string
  toolCalled?: string | null
}

type RecordingState = 'idle' | 'recording' | 'processing'

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([])
  const [recordingState, setRecordingState] = useState<RecordingState>('idle')
  const [callActive, setCallActive] = useState(false)
  const [statusText, setStatusText] = useState('')

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const playAudio = async (text: string) => {
    const res = await fetch('/api/speak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    })
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const audio = new Audio(url)
    await audio.play()
    return new Promise<void>(resolve => { audio.onended = () => resolve() })
  }

  const startCall = async () => {
    setCallActive(true)
    setMessages([])
    setStatusText('Maya is ready...')

    const greeting = "Hello! Thank you for calling Pizza Palace. I'm Maya, how can I help you today?"
    setMessages([{ role: 'assistant', content: greeting }])
    await playAudio(greeting)
    setStatusText('Hold SPACE to speak')
  }

  const endCall = async () => {
    setCallActive(false)
    setMessages([])
    setStatusText('')
  }

  const startRecording = useCallback(async () => {
    if (recordingState !== 'idle' || !callActive) return

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const mediaRecorder = new MediaRecorder(stream)
    mediaRecorderRef.current = mediaRecorder
    audioChunksRef.current = []

    mediaRecorder.ondataavailable = (e) => {
      audioChunksRef.current.push(e.data)
    }

    mediaRecorder.start()
    setRecordingState('recording')
    setStatusText('🔴 Listening...')
  }, [recordingState, callActive])

  const stopRecording = useCallback(async () => {
    if (recordingState !== 'recording') return

    setRecordingState('processing')
    setStatusText('Processing...')

    const mediaRecorder = mediaRecorderRef.current!
    mediaRecorder.stop()
    mediaRecorder.stream.getTracks().forEach(t => t.stop())

    await new Promise<void>(resolve => { mediaRecorder.onstop = () => resolve() })

    const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' })

    // Transcribe
    const formData = new FormData()
    formData.append('audio', audioBlob, 'recording.webm')

    const sttRes = await fetch('/api/transcribe', { method: 'POST', body: formData })
    const { text: userText } = await sttRes.json()

    if (!userText?.trim()) {
      setRecordingState('idle')
      setStatusText('Hold SPACE to speak')
      return
    }

    const newUserMessage: Message = { role: 'user', content: userText }
    const updatedMessages = [...messages, newUserMessage]
    setMessages(updatedMessages)
    scrollToBottom()

    setStatusText('Maya is thinking...')

    // Chat
    const chatRes = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: updatedMessages.map(m => ({ role: m.role, content: m.content }))
      })
    })

    const { reply, toolCalled } = await chatRes.json()

    const assistantMessage: Message = {
      role: 'assistant',
      content: reply,
      toolCalled
    }

    setMessages(prev => [...prev, assistantMessage])
    scrollToBottom()

    setStatusText('Maya is speaking...')
    await playAudio(reply)

    setRecordingState('idle')
    setStatusText('Hold SPACE to speak')
  }, [recordingState, messages])

  // Keyboard handler
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault()
      startRecording()
    }
  }, [startRecording])

  const handleKeyUp = useCallback((e: React.KeyboardEvent) => {
    if (e.code === 'Space') {
      e.preventDefault()
      stopRecording()
    }
  }, [stopRecording])

  return (
    <div
      className="min-h-screen bg-gray-950 text-white flex flex-col items-center p-6"
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      tabIndex={0}
      style={{ outline: 'none' }}
    >
      {/* Header */}
      <div className="w-full max-w-2xl mb-6">
        <h1 className="text-2xl font-bold text-center text-white">🍕 Pizza Palace</h1>
        <p className="text-center text-gray-400 text-sm mt-1">AI Receptionist — Maya</p>
      </div>

      {/* Transcript */}
      <div className="w-full max-w-2xl flex-1 bg-gray-900 rounded-2xl p-4 mb-6 min-h-[400px] max-h-[500px] overflow-y-auto">
        {messages.length === 0 && (
          <div className="flex items-center justify-center h-full text-gray-600">
            <p>Press "Start Call" to begin</p>
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`mb-4 flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm ${msg.role === 'user'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-700 text-gray-100'
              }`}>
              <p className="text-xs font-semibold mb-1 opacity-70">
                {msg.role === 'user' ? 'You' : 'Maya'}
              </p>
              <p>{msg.content}</p>
              {msg.toolCalled && (
                <p className="text-xs mt-2 opacity-60">✅ {msg.toolCalled.replace('_', ' ')}</p>
              )}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Status */}
      {statusText && (
        <p className="text-gray-400 text-sm mb-4">{statusText}</p>
      )}

      {/* Controls */}
      <div className="flex gap-4">
        {!callActive ? (
          <button
            onClick={startCall}
            className="bg-green-600 hover:bg-green-500 text-white font-semibold px-8 py-3 rounded-full transition"
          >
            📞 Start Call
          </button>
        ) : (
          <>
            <button
              onMouseDown={startRecording}
              onMouseUp={stopRecording}
              className={`font-semibold px-8 py-3 rounded-full transition select-none ${recordingState === 'recording'
                  ? 'bg-red-600 scale-95'
                  : recordingState === 'processing'
                    ? 'bg-yellow-600 cursor-not-allowed'
                    : 'bg-blue-600 hover:bg-blue-500'
                }`}
              disabled={recordingState === 'processing'}
            >
              {recordingState === 'recording' ? '🔴 Release to Send' :
                recordingState === 'processing' ? '⏳ Processing...' :
                  '🎤 Hold to Speak'}
            </button>
            <button
              onClick={endCall}
              className="bg-red-700 hover:bg-red-600 text-white font-semibold px-8 py-3 rounded-full transition"
            >
              📵 End Call
            </button>
          </>
        )}
      </div>

      <p className="text-gray-600 text-xs mt-4">
        {callActive ? 'You can also hold SPACE to speak' : ''}
      </p>
    </div>
  )
}