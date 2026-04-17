import { NextRequest, NextResponse } from 'next/server'
import { openai, buildSystemPrompt, tools } from '@/lib/agent'
import { supabase } from '@/lib/supabase'
import OpenAI from 'openai'

const BUSINESS_ID = process.env.BUSINESS_ID!

async function getBusinessContext() {
    const { data } = await supabase
        .from('businesses')
        .select('*')
        .eq('id', BUSINESS_ID)
        .single()
    return data
}

async function handleToolCall(toolName: string, args: Record<string, string>) {
    switch (toolName) {
        case 'confirm_order':
            await supabase.from('orders').insert({
                business_id: BUSINESS_ID,
                customer_name: args.customer_name,
                items: args.items,
                total: args.total,
                status: 'confirmed'
            })
            return 'Order confirmed and saved successfully.'

        case 'book_appointment':
            await supabase.from('bookings').insert({
                business_id: BUSINESS_ID,
                customer_name: args.customer_name,
                service: args.service,
                slot: args.slot,
                status: 'confirmed'
            })
            return 'Booking confirmed and saved successfully.'

        case 'log_unknown_query':
            await supabase.from('call_logs').insert({
                business_id: BUSINESS_ID,
                notes: args.query,
                transcript: []
            })
            return 'Query logged for the team.'

        case 'end_call':
            return `Call ended. Summary: ${args.summary}`

        default:
            return 'Tool executed.'
    }
}

export async function POST(req: NextRequest) {
    try {
        const { messages } = await req.json()
        const business = await getBusinessContext()

        if (!business) {
            return NextResponse.json({ error: 'Business not found' }, { status: 404 })
        }

        const systemPrompt = buildSystemPrompt(business)

        const response = await openai.chat.completions.create({
            model: 'gpt-4o',
            messages: [
                { role: 'system', content: systemPrompt },
                ...messages
            ],
            tools,
            tool_choice: 'auto'
        })

        const message = response.choices[0].message

        // Handle tool calls
        if (message.tool_calls && message.tool_calls.length > 0) {
            const toolCall = message.tool_calls[0]
            if (toolCall.type !== 'function') {
                return NextResponse.json({ error: 'Unsupported tool type' }, { status: 400 })
            }
            const fn = toolCall.function
            const toolName = fn.name
            const toolArgs = JSON.parse(fn.arguments)

            const toolResult = await handleToolCall(toolName, toolArgs)

            // Get final response after tool execution
            const finalResponse = await openai.chat.completions.create({
                model: 'gpt-4o',
                messages: [
                    { role: 'system', content: systemPrompt },
                    ...messages,
                    message,
                    {
                        role: 'tool',
                        tool_call_id: toolCall.id,
                        content: toolResult
                    }
                ],
                tools,
                tool_choice: 'auto'
            })

            return NextResponse.json({
                reply: finalResponse.choices[0].message.content,
                toolCalled: toolName,
                toolArgs
            })
        }

        return NextResponse.json({
            reply: message.content,
            toolCalled: null,
            toolArgs: null
        })
    } catch (error) {
        console.error('Chat error:', error)
        return NextResponse.json({ error: 'Chat failed' }, { status: 500 })
    }
}