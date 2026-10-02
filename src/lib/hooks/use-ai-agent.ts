import { useState, useEffect } from 'react'
import { getAiAgentVisibility } from '@/lib/ai-agent.functions'
import { guestAiAllowed, type AiPlacement } from '@/lib/ai-agent.types'

export function useAiAgentVisibility(placement: AiPlacement) {
  const [visible, setVisible] = useState(false)
  const [allowsGuests, setAllowsGuests] = useState(false)
  const [greeting, setGreeting] = useState('')
  const [sessionMessageLimit, setSessionMessageLimit] = useState<number | null>(null)
  const [chatIconUrl, setChatIconUrl] = useState<string | null>(null)

  useEffect(() => {
    getAiAgentVisibility().then((settings) => {
      const config = (settings.visibility as Record<string, { enabled: boolean; requireAuth: boolean }>) ?? {}
      const entry = config[placement]
      setVisible(entry?.enabled ?? false)
      setAllowsGuests(guestAiAllowed(config, placement))
      setGreeting(settings.greetingMessage ?? '')
      setSessionMessageLimit(settings.sessionMessageLimit ?? null)
      setChatIconUrl(settings.chatIconUrl ?? null)
    }).catch(() => {
      setVisible(false)
    })
  }, [placement])

  return { visible, allowsGuests, greeting, sessionMessageLimit, chatIconUrl }
}
