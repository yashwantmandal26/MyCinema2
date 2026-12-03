export interface UpdateState {
  status: 'idle' | 'available' | 'downloading' | 'ready' | 'installing'
  version?: string
  percent?: number
  error?: string
}
