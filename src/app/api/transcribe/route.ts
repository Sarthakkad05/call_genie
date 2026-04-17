import { NextRequest, NextResponse } from 'next/server'
import { openai } from '@/lib/agent'

export async function POST(req: NextRequest) {
    try {
        const formData = await req.formData()
        const audio = formData.get('audio') as File

        if (!audio) {
            return NextResponse.json({ error: 'No audio file' }, { status: 400 })
        }

        const transcription = await openai.audio.transcriptions.create({
            file: audio,
            model: 'whisper-1',
            language: 'en'
        })

        return NextResponse.json({ text: transcription.text })
    } catch (error) {
        console.error('Transcription error:', error)
        return NextResponse.json({ error: 'Transcription failed' }, { status: 500 })
    }
}