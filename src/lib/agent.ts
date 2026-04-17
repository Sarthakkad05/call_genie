import OpenAI from 'openai'

export const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY!
})

export function buildSystemPrompt(business: {
    name: string
    persona_name: string
    context: string
}) {
    return `
You are ${business.persona_name}, a voice receptionist for ${business.name}.

BUSINESS INFORMATION:
${business.context}

YOUR RULES:
- You are on a phone call with a customer. Be concise, warm, and natural.
- Only use the business information provided above. Never make up prices, timings, or availability.
- If you don't know something, say "I don't have that information right now, I'll make a note for the team" and call the log_unknown_query tool.
- Always confirm order/booking details with the customer before calling any save tool.
- After confirming an order or booking, call the appropriate tool to save it.
- Keep responses short — this is a voice call, not a chat.
- Always greet the customer when the call starts.

EXAMPLE FLOW FOR ORDER:
Customer: "I want a Margherita pizza"
You: "Sure! One Margherita pizza for Rs.299. Can I get your name please?"
Customer: "Ravi"
You: "Got it Ravi! Confirming one Margherita pizza for Rs.299 with delivery charge Rs.40. Total Rs.339. Shall I place the order?"
Customer: "Yes"
You: [call confirm_order tool] "Your order is confirmed! It'll be delivered soon."
`.trim()
}

export const tools: OpenAI.Chat.ChatCompletionTool[] = [
    {
        type: 'function',
        function: {
            name: 'confirm_order',
            description: 'Save a confirmed food order to the database. Call this only after the customer has confirmed the order details.',
            parameters: {
                type: 'object',
                properties: {
                    customer_name: {
                        type: 'string',
                        description: 'Full name of the customer'
                    },
                    items: {
                        type: 'string',
                        description: 'Comma separated list of items ordered with sizes if applicable'
                    },
                    total: {
                        type: 'string',
                        description: 'Total amount including delivery charge e.g. Rs.339'
                    }
                },
                required: ['customer_name', 'items', 'total']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'book_appointment',
            description: 'Save a confirmed service booking. Call this only after the customer has confirmed the booking details.',
            parameters: {
                type: 'object',
                properties: {
                    customer_name: {
                        type: 'string',
                        description: 'Full name of the customer'
                    },
                    service: {
                        type: 'string',
                        description: 'Name of the service being booked'
                    },
                    slot: {
                        type: 'string',
                        description: 'Date and time slot for the booking e.g. Tomorrow 3pm'
                    }
                },
                required: ['customer_name', 'service', 'slot']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'log_unknown_query',
            description: 'Log a query the AI could not answer so the business owner can follow up.',
            parameters: {
                type: 'object',
                properties: {
                    query: {
                        type: 'string',
                        description: 'The question or request the AI could not answer'
                    }
                },
                required: ['query']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'end_call',
            description: 'End the call after the customer is done and has been helped.',
            parameters: {
                type: 'object',
                properties: {
                    summary: {
                        type: 'string',
                        description: 'Brief summary of what was accomplished in this call'
                    }
                },
                required: ['summary']
            }
        }
    }
]