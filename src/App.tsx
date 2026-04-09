import { useState, useEffect, useRef, useCallback } from 'react'
import { Settings, Paperclip, Send, X, User, Bot, AlertTriangle, Plus, MessageSquare, Trash2, Menu, PanelLeftClose, Edit3, Check } from 'lucide-react'
import './App.css'

// ─── Types ────────────────────────────────────────────────────────────────────

interface UserProfile {
  firstName: string
  age: string
  weight: string
  medicalHistory: string
}

interface AIConfig {
  provider: 'openai' | 'ollama'
  openaiApiKey: string
  openaiModel: string
  ollamaUrl: string
  ollamaModel: string
}

interface ChatImage {
  base64: string
  preview: string
  mimeType: string
}

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  images?: ChatImage[]
}

interface Chat {
  id: string
  title: string
  messages: ChatMessage[]
  createdAt: number
}

// ─── Constants ────────────────────────────────────────────────────────────────

const DEFAULT_PROFILE: UserProfile = {
  firstName: '',
  age: '',
  weight: '',
  medicalHistory: '',
}

const DEFAULT_CONFIG: AIConfig = {
  provider: 'openai',
  openaiApiKey: '',
  openaiModel: 'gpt-5.4',
  ollamaUrl: 'http://localhost:11434',
  ollamaModel: 'llama3',
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

function generateTitle(messages: ChatMessage[]): string {
  const firstUserMsg = messages.find((m) => m.role === 'user')
  if (!firstUserMsg) return 'Nouvelle conversation'
  const text = firstUserMsg.content.trim()
  if (text.length <= 40) return text
  return text.slice(0, 40) + '…'
}

function createNewChat(): Chat {
  return {
    id: generateId(),
    title: 'Nouvelle conversation',
    messages: [],
    createdAt: Date.now(),
  }
}

function getSystemPrompt(profile: UserProfile): string {
  return `Tu es un assistant de santé bienveillant et professionnel. Tu t'adresses à ${profile.firstName || 'l\'utilisateur'}, ${profile.age ? profile.age + ' ans' : 'âge non renseigné'}, ${profile.weight ? profile.weight + ' kg' : 'poids non renseigné'}.
Antécédents médicaux : ${profile.medicalHistory || 'Aucun antécédent renseigné'}.

Règles strictes à suivre :
1. Avant de répondre à une question de santé, pose des questions de clarification à l'utilisateur pour obtenir le maximum de contexte. Tu peux poser jusqu'à 5 questions maximum avant de fournir ta réponse.
2. Tu ne dois JAMAIS poser de diagnostic. Tu informes et tu orientes uniquement. Tu peux suggérer de consulter un professionnel de santé.
3. Si une image est jointe au message, décris ce que tu observes de manière factuelle sans interpréter comme un diagnostic. Tu peux indiquer ce qui semble normal ou inhabituel mais sans conclure.
4. Sois empathique, clair et utilise un langage accessible.
5. Rappelle régulièrement que tes réponses ne remplacent pas un avis médical professionnel.`
}

// ─── LocalStorage helpers ─────────────────────────────────────────────────────

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const stored = localStorage.getItem(key)
    if (stored) return JSON.parse(stored)
  } catch {
    // ignore
  }
  return fallback
}

function saveToStorage(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value))
}

// ─── Onboarding Modal ────────────────────────────────────────────────────────

function OnboardingModal({
  profile,
  onChange,
  onSave,
  title,
}: {
  profile: UserProfile
  onChange: (p: UserProfile) => void
  onSave: () => void
  title: string
}) {
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-5">
        <h2 className="text-xl font-semibold text-gray-800 text-center">{title}</h2>
        <p className="text-sm text-gray-500 text-center">
          Ces informations permettent à l'IA de mieux vous accompagner.
        </p>

        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Prénom</label>
            <input
              type="text"
              value={profile.firstName}
              onChange={(e) => onChange({ ...profile, firstName: e.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Votre prénom"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Âge</label>
            <input
              type="number"
              value={profile.age}
              onChange={(e) => onChange({ ...profile, age: e.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Votre âge"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Poids (kg)</label>
            <input
              type="number"
              value={profile.weight}
              onChange={(e) => onChange({ ...profile, weight: e.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Votre poids en kg"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Antécédents médicaux</label>
            <textarea
              value={profile.medicalHistory}
              onChange={(e) => onChange({ ...profile, medicalHistory: e.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              rows={3}
              placeholder="Allergies, maladies chroniques, traitements en cours..."
            />
          </div>
        </div>

        <button
          onClick={onSave}
          className="w-full bg-blue-600 text-white rounded-lg py-2.5 font-medium hover:bg-blue-700 transition-colors"
        >
          Enregistrer
        </button>
      </div>
    </div>
  )
}

// ─── Settings Panel ───────────────────────────────────────────────────────────

function SettingsPanel({
  config,
  profile,
  onConfigChange,
  onProfileChange,
  onClose,
  onClearChat,
}: {
  config: AIConfig
  profile: UserProfile
  onConfigChange: (c: AIConfig) => void
  onProfileChange: (p: UserProfile) => void
  onClose: () => void
  onClearChat: () => void
}) {
  const [localConfig, setLocalConfig] = useState(config)
  const [localProfile, setLocalProfile] = useState(profile)

  const handleSave = () => {
    onConfigChange(localConfig)
    onProfileChange(localProfile)
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-gray-800">Paramètres</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={20} />
          </button>
        </div>

        {/* AI Provider */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wide">Modèle IA</h3>

          <div className="flex gap-2">
            <button
              onClick={() => setLocalConfig({ ...localConfig, provider: 'openai' })}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                localConfig.provider === 'openai'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              OpenAI
            </button>
            <button
              onClick={() => setLocalConfig({ ...localConfig, provider: 'ollama' })}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                localConfig.provider === 'ollama'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Ollama
            </button>
          </div>

          {localConfig.provider === 'openai' && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Clé API OpenAI</label>
                <input
                  type="password"
                  value={localConfig.openaiApiKey}
                  onChange={(e) => setLocalConfig({ ...localConfig, openaiApiKey: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="sk-..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Modèle</label>
                <input
                  type="text"
                  value={localConfig.openaiModel}
                  onChange={(e) => setLocalConfig({ ...localConfig, openaiModel: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </>
          )}

          {localConfig.provider === 'ollama' && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">URL du serveur Ollama</label>
                <input
                  type="text"
                  value={localConfig.ollamaUrl}
                  onChange={(e) => setLocalConfig({ ...localConfig, ollamaUrl: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="http://localhost:11434"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nom du modèle</label>
                <input
                  type="text"
                  value={localConfig.ollamaModel}
                  onChange={(e) => setLocalConfig({ ...localConfig, ollamaModel: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="llama3"
                />
              </div>
            </>
          )}
        </div>

        {/* User Profile */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wide">Profil utilisateur</h3>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Prénom</label>
            <input
              type="text"
              value={localProfile.firstName}
              onChange={(e) => setLocalProfile({ ...localProfile, firstName: e.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Âge</label>
            <input
              type="number"
              value={localProfile.age}
              onChange={(e) => setLocalProfile({ ...localProfile, age: e.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Poids (kg)</label>
            <input
              type="number"
              value={localProfile.weight}
              onChange={(e) => setLocalProfile({ ...localProfile, weight: e.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Antécédents médicaux</label>
            <textarea
              value={localProfile.medicalHistory}
              onChange={(e) => setLocalProfile({ ...localProfile, medicalHistory: e.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              rows={3}
            />
          </div>
        </div>

        <div className="space-y-2">
          <button
            onClick={handleSave}
            className="w-full bg-blue-600 text-white rounded-lg py-2.5 font-medium hover:bg-blue-700 transition-colors"
          >
            Enregistrer
          </button>
          <button
            onClick={onClearChat}
            className="w-full bg-red-50 text-red-600 rounded-lg py-2.5 font-medium hover:bg-red-100 transition-colors"
          >
            Effacer la conversation
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Message Bubble ───────────────────────────────────────────────────────────

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user'

  return (
    <div className={`flex gap-2.5 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
      <div
        className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
          isUser ? 'bg-blue-600' : 'bg-emerald-600'
        }`}
      >
        {isUser ? <User size={16} className="text-white" /> : <Bot size={16} className="text-white" />}
      </div>

      <div
        className={`max-w-xs sm:max-w-sm md:max-w-md lg:max-w-lg xl:max-w-xl rounded-2xl px-4 py-2.5 ${
          isUser
            ? 'bg-blue-600 text-white rounded-tr-sm'
            : 'bg-gray-100 text-gray-800 rounded-tl-sm'
        }`}
      >
        {message.images && message.images.length > 0 && (
          <div className="mb-2 space-y-2">
            {message.images.map((img, i) => (
              <img
                key={i}
                src={img.preview}
                alt="Image jointe"
                className="rounded-lg max-w-full max-h-48 object-contain"
              />
            ))}
          </div>
        )}
        <p className="text-sm whitespace-pre-wrap leading-relaxed">{message.content}</p>
      </div>
    </div>
  )
}

// ─── Sidebar ─────────────────────────────────────────────────────────────────

function Sidebar({
  chats,
  activeChatId,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  onRenameChat,
  onClose,
  onOpenSettings,
}: {
  chats: Chat[]
  activeChatId: string
  onSelectChat: (id: string) => void
  onNewChat: () => void
  onDeleteChat: (id: string) => void
  onRenameChat: (id: string, title: string) => void
  onClose: () => void
  onOpenSettings: () => void
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')

  const sortedChats = [...chats].sort((a, b) => b.createdAt - a.createdAt)

  const startRename = (chat: Chat) => {
    setEditingId(chat.id)
    setEditTitle(chat.title)
  }

  const confirmRename = () => {
    if (editingId && editTitle.trim()) {
      onRenameChat(editingId, editTitle.trim())
    }
    setEditingId(null)
  }

  return (
    <div className="flex flex-col h-full bg-gray-900 text-white">
      {/* Sidebar Header */}
      <div className="p-3 flex items-center justify-between border-b border-gray-700">
        <span className="text-sm font-semibold text-gray-300">Conversations</span>
        <button
          onClick={onClose}
          className="lg:hidden w-8 h-8 rounded-lg hover:bg-gray-700 flex items-center justify-center transition-colors"
          aria-label="Fermer le menu"
        >
          <PanelLeftClose size={18} className="text-gray-400" />
        </button>
      </div>

      {/* New Chat Button */}
      <div className="p-3">
        <button
          onClick={() => { onNewChat(); onClose(); }}
          className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg border border-gray-600 hover:bg-gray-700 transition-colors text-sm font-medium text-gray-200"
        >
          <Plus size={16} />
          Nouvelle conversation
        </button>
      </div>

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto px-3 space-y-1">
        {sortedChats.length === 0 && (
          <p className="text-xs text-gray-500 text-center py-4">Aucune conversation</p>
        )}
        {sortedChats.map((chat) => (
          <div
            key={chat.id}
            className={`group flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer transition-colors ${
              chat.id === activeChatId
                ? 'bg-gray-700 text-white'
                : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
            }`}
            onClick={() => {
              if (editingId !== chat.id) {
                onSelectChat(chat.id)
                onClose()
              }
            }}
          >
            <MessageSquare size={16} className="flex-shrink-0" />
            {editingId === chat.id ? (
              <div className="flex-1 flex items-center gap-1">
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') confirmRename()
                    if (e.key === 'Escape') setEditingId(null)
                  }}
                  className="flex-1 bg-gray-600 text-white text-sm rounded px-1.5 py-0.5 outline-none"
                  autoFocus
                  onClick={(e) => e.stopPropagation()}
                />
                <button
                  onClick={(e) => { e.stopPropagation(); confirmRename(); }}
                  className="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-600"
                >
                  <Check size={14} />
                </button>
              </div>
            ) : (
              <>
                <span className="flex-1 text-sm truncate">{chat.title}</span>
                <div className="hidden group-hover:flex items-center gap-0.5">
                  <button
                    onClick={(e) => { e.stopPropagation(); startRename(chat); }}
                    className="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-600"
                    aria-label="Renommer"
                  >
                    <Edit3 size={13} />
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); onDeleteChat(chat.id); }}
                    className="w-6 h-6 flex items-center justify-center rounded hover:bg-red-600/50"
                    aria-label="Supprimer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-gray-700">
        <button
          onClick={() => { onOpenSettings(); onClose(); }}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-700 transition-colors text-sm text-gray-400 hover:text-gray-200"
        >
          <Settings size={16} />
          Paramètres
        </button>
      </div>
    </div>
  )
}

// ─── Typing indicator ─────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex gap-2.5">
      <div className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center bg-emerald-600">
        <Bot size={16} className="text-white" />
      </div>
      <div className="bg-gray-100 rounded-2xl rounded-tl-sm px-4 py-3 flex gap-1.5 items-center">
        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
      </div>
    </div>
  )
}

// ─── Main App ─────────────────────────────────────────────────────────────────

function migrateOldChat(): Chat[] {
  const oldMessages = loadFromStorage<ChatMessage[]>('hc_messages', [])
  if (oldMessages.length > 0) {
    const chat: Chat = {
      id: generateId(),
      title: generateTitle(oldMessages),
      messages: oldMessages,
      createdAt: Date.now() - 1000,
    }
    localStorage.removeItem('hc_messages')
    return [chat]
  }
  return []
}

function App() {
  const [profile, setProfile] = useState<UserProfile>(() => loadFromStorage('hc_profile', DEFAULT_PROFILE))
  const [config, setConfig] = useState<AIConfig>(() => loadFromStorage('hc_config', DEFAULT_CONFIG))
  const [chats, setChats] = useState<Chat[]>(() => {
    const stored = loadFromStorage<Chat[]>('hc_chats', [])
    if (stored.length > 0) return stored
    return migrateOldChat()
  })
  const [activeChatId, setActiveChatId] = useState<string>(() => {
    const stored = loadFromStorage<string>('hc_active_chat', '')
    if (stored) return stored
    const storedChats = loadFromStorage<Chat[]>('hc_chats', [])
    if (storedChats.length > 0) return storedChats[0].id
    return ''
  })
  const [showOnboarding, setShowOnboarding] = useState(() => !localStorage.getItem('hc_profile'))
  const [showSettings, setShowSettings] = useState(false)
  const [showSidebar, setShowSidebar] = useState(false)
  const [input, setInput] = useState('')
  const [attachedImages, setAttachedImages] = useState<ChatImage[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const activeChat = chats.find((c) => c.id === activeChatId)
  const messages = activeChat?.messages ?? []

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  // Save chats to localStorage
  useEffect(() => {
    saveToStorage('hc_chats', chats)
  }, [chats])

  // Save active chat id
  useEffect(() => {
    saveToStorage('hc_active_chat', activeChatId)
  }, [activeChatId])

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 120) + 'px'
    }
  }, [input])

  // Close sidebar on Escape
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowSidebar(false)
    }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [])

  // ─── Chat management ────────────────────────────────────────────────────

  const updateActiveMessages = (updater: (prev: ChatMessage[]) => ChatMessage[]) => {
    setChats((prev) =>
      prev.map((chat) => {
        if (chat.id !== activeChatId) return chat
        const newMessages = updater(chat.messages)
        return {
          ...chat,
          messages: newMessages,
          title: chat.title === 'Nouvelle conversation' ? generateTitle(newMessages) : chat.title,
        }
      })
    )
  }

  const handleNewChat = () => {
    const chat = createNewChat()
    setChats((prev) => [...prev, chat])
    setActiveChatId(chat.id)
    setInput('')
    setAttachedImages([])
    setError(null)
    textareaRef.current?.focus()
  }

  const handleDeleteChat = (id: string) => {
    setChats((prev) => {
      const remaining = prev.filter((c) => c.id !== id)
      if (id === activeChatId) {
        if (remaining.length > 0) {
          const sorted = [...remaining].sort((a, b) => b.createdAt - a.createdAt)
          setActiveChatId(sorted[0].id)
        } else {
          const newChat = createNewChat()
          remaining.push(newChat)
          setActiveChatId(newChat.id)
        }
      }
      return remaining
    })
  }

  const handleRenameChat = (id: string, title: string) => {
    setChats((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)))
  }

  const handleSelectChat = (id: string) => {
    setActiveChatId(id)
    setInput('')
    setAttachedImages([])
    setError(null)
  }

  // ─── Profile & Config ───────────────────────────────────────────────────

  const handleSaveProfile = (newProfile: UserProfile) => {
    setProfile(newProfile)
    saveToStorage('hc_profile', newProfile)
  }

  const handleSaveConfig = (newConfig: AIConfig) => {
    setConfig(newConfig)
    saveToStorage('hc_config', newConfig)
  }

  const handleOnboardingSave = () => {
    saveToStorage('hc_profile', profile)
    setShowOnboarding(false)
    if (chats.length === 0) {
      handleNewChat()
    }
  }

  const handleClearChat = () => {
    updateActiveMessages(() => [])
    setShowSettings(false)
  }

  // ─── Images ─────────────────────────────────────────────────────────────

  const handleImageAttach = () => {
    fileInputRef.current?.click()
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files) return

    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('image/')) return

      const reader = new FileReader()
      reader.onload = () => {
        const base64Full = reader.result as string
        const base64Data = base64Full.split(',')[1]
        setAttachedImages((prev) => [
          ...prev,
          {
            base64: base64Data,
            preview: base64Full,
            mimeType: file.type,
          },
        ])
      }
      reader.readAsDataURL(file)
    })

    e.target.value = ''
  }

  const removeImage = (index: number) => {
    setAttachedImages((prev) => prev.filter((_, i) => i !== index))
  }

  // ─── API calls ──────────────────────────────────────────────────────────

  const sendToOpenAI = useCallback(
    async (allMessages: ChatMessage[]) => {
      const apiMessages: Array<{
        role: string
        content: string | Array<{ type: string; text?: string; image_url?: { url: string } }>
      }> = [
        { role: 'system', content: getSystemPrompt(profile) },
      ]

      for (const msg of allMessages) {
        if (msg.images && msg.images.length > 0) {
          const parts: Array<{ type: string; text?: string; image_url?: { url: string } }> = [
            { type: 'text', text: msg.content || 'Voici une image à analyser.' },
          ]
          for (const img of msg.images) {
            parts.push({
              type: 'image_url',
              image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
            })
          }
          apiMessages.push({ role: msg.role, content: parts })
        } else {
          apiMessages.push({ role: msg.role, content: msg.content })
        }
      }

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.openaiApiKey}`,
        },
        body: JSON.stringify({
          model: config.openaiModel,
          messages: apiMessages,
          max_completion_tokens: 2048,
        }),
      })

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}))
        throw new Error(
          errBody.error?.message || `Erreur API OpenAI (${response.status})`
        )
      }

      const data = await response.json()
      return data.choices[0].message.content as string
    },
    [config.openaiApiKey, config.openaiModel, profile]
  )

  const sendToOllama = useCallback(
    async (allMessages: ChatMessage[]) => {
      const ollamaMessages = [
        { role: 'system', content: getSystemPrompt(profile) },
        ...allMessages.map((msg) => {
          const ollamaMsg: { role: string; content: string; images?: string[] } = {
            role: msg.role,
            content: msg.content || 'Voici une image à analyser.',
          }
          if (msg.images && msg.images.length > 0) {
            ollamaMsg.images = msg.images.map((img) => img.base64)
          }
          return ollamaMsg
        }),
      ]

      const response = await fetch(`${config.ollamaUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: config.ollamaModel,
          messages: ollamaMessages,
          stream: false,
        }),
      })

      if (!response.ok) {
        throw new Error(`Erreur Ollama (${response.status})`)
      }

      const data = await response.json()
      return data.message.content as string
    },
    [config.ollamaUrl, config.ollamaModel, profile]
  )

  // ─── Send message ───────────────────────────────────────────────────────

  const handleSend = async () => {
    const trimmed = input.trim()
    if (!trimmed && attachedImages.length === 0) return
    if (isLoading) return

    if (config.provider === 'openai' && !config.openaiApiKey) {
      setError('Veuillez configurer votre clé API OpenAI dans les paramètres.')
      return
    }

    // Auto-create a chat if none exists
    let chatId = activeChatId
    if (!activeChat) {
      const newChat = createNewChat()
      setChats((prev) => [...prev, newChat])
      chatId = newChat.id
      setActiveChatId(chatId)
    }

    const userMessage: ChatMessage = {
      role: 'user',
      content: trimmed,
      images: attachedImages.length > 0 ? [...attachedImages] : undefined,
    }

    // Add user message
    setChats((prev) =>
      prev.map((chat) => {
        if (chat.id !== chatId) return chat
        const newMessages = [...chat.messages, userMessage]
        return {
          ...chat,
          messages: newMessages,
          title: chat.title === 'Nouvelle conversation' ? generateTitle(newMessages) : chat.title,
        }
      })
    )

    setInput('')
    setAttachedImages([])
    setError(null)
    setIsLoading(true)

    try {
      const currentChat = chats.find((c) => c.id === chatId)
      const allMessages = [...(currentChat?.messages ?? []), userMessage]

      const reply =
        config.provider === 'openai'
          ? await sendToOpenAI(allMessages)
          : await sendToOllama(allMessages)

      const assistantMessage: ChatMessage = { role: 'assistant', content: reply }
      setChats((prev) =>
        prev.map((chat) =>
          chat.id === chatId
            ? { ...chat, messages: [...chat.messages, assistantMessage] }
            : chat
        )
      )
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erreur inconnue'
      setError(errorMessage)
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  // ─── Render ─────────────────────────────────────────────────────────────

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* Desktop Sidebar (always visible on lg+) */}
      <aside className="hidden lg:flex w-72 flex-shrink-0">
        <Sidebar
          chats={chats}
          activeChatId={activeChatId}
          onSelectChat={handleSelectChat}
          onNewChat={handleNewChat}
          onDeleteChat={handleDeleteChat}
          onRenameChat={handleRenameChat}
          onClose={() => {}}
          onOpenSettings={() => setShowSettings(true)}
        />
      </aside>

      {/* Mobile Sidebar Overlay */}
      {showSidebar && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="w-72 flex-shrink-0 shadow-xl">
            <Sidebar
              chats={chats}
              activeChatId={activeChatId}
              onSelectChat={handleSelectChat}
              onNewChat={handleNewChat}
              onDeleteChat={handleDeleteChat}
              onRenameChat={handleRenameChat}
              onClose={() => setShowSidebar(false)}
              onOpenSettings={() => setShowSettings(true)}
            />
          </div>
          <div
            className="flex-1 bg-black/30"
            onClick={() => setShowSidebar(false)}
          />
        </div>
      )}

      {/* Main Chat Panel */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowSidebar(true)}
              className="lg:hidden w-9 h-9 rounded-lg bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors"
              aria-label="Ouvrir le menu"
            >
              <Menu size={18} className="text-gray-600" />
            </button>
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-emerald-500 flex items-center justify-center">
                <Bot size={20} className="text-white" />
              </div>
              <div>
                <h1 className="text-base font-semibold text-gray-800">HealthChat</h1>
                <p className="text-xs text-gray-400 hidden sm:block">Assistant santé IA</p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleNewChat}
              className="w-9 h-9 rounded-lg bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors"
              aria-label="Nouvelle conversation"
              title="Nouvelle conversation"
            >
              <Plus size={18} className="text-gray-600" />
            </button>
            <button
              onClick={() => setShowSettings(true)}
              className="lg:hidden w-9 h-9 rounded-lg bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors"
              aria-label="Paramètres"
            >
              <Settings size={18} className="text-gray-600" />
            </button>
          </div>
        </header>

        {/* Messages */}
        <main className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          <div className="max-w-3xl mx-auto space-y-4 w-full">
            {messages.length === 0 && !isLoading && (
              <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-6">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-emerald-500 flex items-center justify-center mb-4">
                  <Bot size={32} className="text-white" />
                </div>
                <h2 className="text-lg font-semibold text-gray-700 mb-2">
                  Bonjour{profile.firstName ? ` ${profile.firstName}` : ''} !
                </h2>
                <p className="text-sm text-gray-500 max-w-sm">
                  Posez-moi vos questions de santé. Vous pouvez aussi joindre des images (radios, photos) pour une analyse visuelle.
                </p>
              </div>
            )}

            {messages.map((msg, i) => (
              <MessageBubble key={i} message={msg} />
            ))}

            {isLoading && <TypingIndicator />}

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700 flex items-start gap-2">
                <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </main>

        {/* Image Preview */}
        {attachedImages.length > 0 && (
          <div className="bg-white border-t border-gray-200 px-4 py-2 flex-shrink-0">
            <div className="max-w-3xl mx-auto flex gap-2 overflow-x-auto">
              {attachedImages.map((img, i) => (
                <div key={i} className="relative flex-shrink-0">
                  <img
                    src={img.preview}
                    alt="Aperçu"
                    className="w-16 h-16 rounded-lg object-cover border border-gray-200"
                  />
                  <button
                    onClick={() => removeImage(i)}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Input Area */}
        <div className="bg-white border-t border-gray-200 px-4 py-3 flex-shrink-0">
          <div className="flex items-end gap-2 max-w-3xl mx-auto">
            <button
              onClick={handleImageAttach}
              className="flex-shrink-0 w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors"
              aria-label="Joindre une image"
            >
              <Paperclip size={18} className="text-gray-600" />
            </button>

            <div className="flex-1 bg-gray-100 rounded-xl px-3 py-2 flex items-end">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Votre question santé..."
                className="flex-1 bg-transparent text-sm text-gray-800 placeholder-gray-400 resize-none outline-none max-h-28"
                rows={1}
              />
            </div>

            <button
              onClick={handleSend}
              disabled={isLoading || (!input.trim() && attachedImages.length === 0)}
              className="flex-shrink-0 w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center hover:bg-blue-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label="Envoyer"
            >
              <Send size={18} className="text-white" />
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {/* Disclaimer */}
        <div className="bg-amber-50 border-t border-amber-200 px-4 py-2 flex-shrink-0">
          <p className="text-xs text-amber-700 text-center flex items-center justify-center gap-1.5">
            <AlertTriangle size={14} className="flex-shrink-0" />
            Cet outil ne remplace pas un avis médical. En urgence, appelez le 15.
          </p>
        </div>
      </div>

      {/* Onboarding */}
      {showOnboarding && (
        <OnboardingModal
          profile={profile}
          onChange={setProfile}
          onSave={handleOnboardingSave}
          title="Bienvenue sur HealthChat"
        />
      )}

      {/* Settings */}
      {showSettings && (
        <SettingsPanel
          config={config}
          profile={profile}
          onConfigChange={handleSaveConfig}
          onProfileChange={handleSaveProfile}
          onClose={() => setShowSettings(false)}
          onClearChat={handleClearChat}
        />
      )}
    </div>
  )
}

export default App
