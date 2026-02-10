'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { uploadAndTrainDocument, useRAGKnowledgeBase } from '@/lib/ragKnowledgeBase'
import { copyToClipboard } from '@/lib/clipboard'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { FiUpload, FiTrash2, FiCopy, FiRefreshCw, FiCheck, FiFileText, FiSend, FiAlertCircle, FiLoader } from 'react-icons/fi'

const SALES_PITCH_AGENT_ID = '698b5b318c4a78b224c63ed7'
const RAG_ID = '698b5b1ebc05ca46d093273d'


interface PitchData {
  pitch_content?: string
  value_propositions?: string
  key_benefits?: string
  call_to_action?: string
}

interface PitchResult {
  summary?: string
  data?: PitchData
}

interface UploadingFile {
  name: string
  status: 'uploading' | 'success' | 'error'
  error?: string
}

const SAMPLE_PITCH: PitchResult = {
  summary: 'Executive summary sales pitch emphasizing unique value, decision-maker benefits, and a strong call to action.',
  data: {
    pitch_content: '## Executive Summary: Unlock Unmatched Value for Your Organization\n\nIn today\u2019s dynamic marketplace, agility, efficiency, and strategic innovation are the keys to sustainable growth. Our product is engineered to empower forward-thinking organizations to stay ahead of the curve, delivering measurable impact from day one.\n\n### Compelling Value Proposition\nExperience a best-in-class solution that streamlines operations, accelerates decision-making, and fuels competitive advantage \u2014 all while driving significant ROI. Our product integrates seamlessly into your existing workflows, delivering results the C-suite can measure and celebrate.\n\n### Key Benefits\n- **Increase Operational Efficiency:** Streamline complex processes, reduce manual effort, and accelerate time-to-value across departments.\n- **Enhance Data-Driven Decisions:** Unlock deep insights and analytics, enabling confident decisions that shape sustainable business outcomes.\n- **Boost Team Productivity:** Enable your teams with intuitive tools that increase output, optimize collaboration, and elevate organizational performance.\n- **Mitigate Risks:** Advanced security and compliance controls protect your organization, reducing exposure and upholding brand trust.\n- **Future-Proof Scalability:** Designed to grow as you grow, ensuring peak performance and cost-efficiency now and in the future.\n\n### Competitive Differentiators\nOur product sets itself apart through rapid deployment, unrivaled user experience, and a customer-centric support model that ensures your success is our top priority. With proven results across multiple industries, we deliver tangible value others cannot match.\n\n### Call to Action\nJoin industry leaders who are transforming their operations and accelerating their growth with our solution. Schedule your personalized executive briefing today and discover how we can deliver exceptional results for your business.',
    value_propositions: 'operational efficiency, accelerated decision-making, seamless integration, measurable ROI, security and compliance',
    key_benefits: 'Increase Operational Efficiency, Enhance Data-Driven Decisions, Boost Team Productivity, Mitigate Risks, Future-Proof Scalability',
    call_to_action: 'Schedule your personalized executive briefing today and discover how we can deliver exceptional results for your business.',
  },
}

function renderMarkdown(md: string): string {
  let html = md
  html = html.replace(/&/g, '&amp;')
  html = html.replace(/</g, '&lt;')
  html = html.replace(/>/g, '&gt;')
  html = html.replace(/^### (.+)$/gm, '<h3 class="text-lg font-medium tracking-wide mt-6 mb-2" style="letterSpacing:0.05em">$1</h3>')
  html = html.replace(/^## (.+)$/gm, '<h2 class="text-xl font-medium tracking-wide mt-6 mb-3" style="letterSpacing:0.08em">$1</h2>')
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong class="font-medium">$1</strong>')
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>')
  html = html.replace(/^- (.+)$/gm, '<li class="ml-4 mb-1 leading-relaxed">$1</li>')
  html = html.replace(/(<li[^>]*>.*<\/li>\n?)+/g, (match) => `<ul class="my-3 list-disc list-outside ml-2">${match}</ul>`)
  html = html.replace(/\u2014/g, '\u2014')
  const paragraphs = html.split('\n\n')
  html = paragraphs.map(p => {
    const trimmed = p.trim()
    if (!trimmed) return ''
    if (trimmed.startsWith('<h') || trimmed.startsWith('<ul') || trimmed.startsWith('<li')) return trimmed
    if (trimmed.includes('<h') || trimmed.includes('<ul')) return trimmed
    return `<p class="mb-4 leading-relaxed">${trimmed}</p>`
  }).join('\n')
  html = html.replace(/\n(?!<)/g, '<br/>')
  return html
}

function getFileExtension(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  return ext
}

function FileTypeBadge({ ext }: { ext: string }) {
  return (
    <Badge variant="secondary" className="text-xs uppercase tracking-widest font-light">
      {ext}
    </Badge>
  )
}

export default function Home() {
  const [context, setContext] = useState('')
  const [pitchResult, setPitchResult] = useState<PitchResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [showSample, setShowSample] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [uploadingFiles, setUploadingFiles] = useState<UploadingFile[]>([])
  const [isDragOver, setIsDragOver] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const { documents, loading: docsLoading, error: docsError, fetchDocuments, uploadDocument, removeDocuments } = useRAGKnowledgeBase()

  useEffect(() => {
    fetchDocuments(RAG_ID)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const displayResult = showSample ? SAMPLE_PITCH : pitchResult

  const valuePropositions = displayResult?.data?.value_propositions
    ? displayResult.data.value_propositions.split(',').map((s: string) => s.trim()).filter(Boolean)
    : []

  const keyBenefits = displayResult?.data?.key_benefits
    ? displayResult.data.key_benefits.split(',').map((s: string) => s.trim()).filter(Boolean)
    : []

  const callToAction = displayResult?.data?.call_to_action ?? ''
  const pitchContent = displayResult?.data?.pitch_content ?? ''

  const handleFileUpload = useCallback(async (files: FileList | File[]) => {
    const fileArray = Array.from(files)
    const supported = fileArray.filter(f => {
      const ext = getFileExtension(f.name)
      return ['pdf', 'docx', 'txt'].includes(ext)
    })

    if (supported.length === 0) return

    const newUploading: UploadingFile[] = supported.map(f => ({
      name: f.name,
      status: 'uploading' as const,
    }))
    setUploadingFiles(prev => [...prev, ...newUploading])

    for (const file of supported) {
      try {
        const result = await uploadAndTrainDocument(RAG_ID, file)
        setUploadingFiles(prev =>
          prev.map(uf =>
            uf.name === file.name
              ? { ...uf, status: result.success ? 'success' : 'error', error: result.error }
              : uf
          )
        )
      } catch {
        setUploadingFiles(prev =>
          prev.map(uf =>
            uf.name === file.name
              ? { ...uf, status: 'error', error: 'Upload failed' }
              : uf
          )
        )
      }
    }

    await fetchDocuments(RAG_ID)

    setTimeout(() => {
      setUploadingFiles(prev => prev.filter(uf => uf.status !== 'success'))
    }, 2000)
  }, [fetchDocuments])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(false)
    if (e.dataTransfer.files?.length) {
      handleFileUpload(e.dataTransfer.files)
    }
  }, [handleFileUpload])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(false)
  }, [])

  const handleDeleteDoc = useCallback(async (fileName: string) => {
    await removeDocuments(RAG_ID, [fileName])
  }, [removeDocuments])

  const handleGenerate = useCallback(async () => {
    setLoading(true)
    setError(null)
    setActiveAgentId(SALES_PITCH_AGENT_ID)

    const message = context.trim()
      ? `Generate a compelling executive sales pitch. Additional context: ${context.trim()}`
      : 'Generate a compelling executive summary sales pitch for the product. Focus on the key value propositions, benefits for decision-makers, and include a strong call to action.'

    try {
      const apiResult = await callAIAgent(message, SALES_PITCH_AGENT_ID)
      if (apiResult.success && apiResult.response?.status === 'success') {
        const result = apiResult.response.result
        setPitchResult({
          summary: result?.summary,
          data: {
            pitch_content: result?.data?.pitch_content,
            value_propositions: result?.data?.value_propositions,
            key_benefits: result?.data?.key_benefits,
            call_to_action: result?.data?.call_to_action,
          },
        })
      } else {
        setError(apiResult.response?.message ?? apiResult.error ?? 'Failed to generate pitch. Please try again.')
      }
    } catch {
      setError('An unexpected error occurred. Please try again.')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }, [context])

  const handleCopy = useCallback(async () => {
    if (!pitchContent) return
    const success = await copyToClipboard(pitchContent)
    if (success) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }, [pitchContent])

  const handleRegenerate = useCallback(async () => {
    if (showSample) return
    await handleGenerate()
  }, [showSample, handleGenerate])

  const docList = Array.isArray(documents) ? documents : []
  const hasDocuments = docList.length > 0

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        {/* Header */}
        <header className="mb-12 lg:mb-16">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="font-serif text-3xl lg:text-4xl font-light tracking-wide text-foreground" style={{ letterSpacing: '0.1em' }}>
                Sales Pitch Generator
              </h1>
              <p className="mt-2 text-muted-foreground font-light text-sm lg:text-base tracking-wide" style={{ lineHeight: '1.8' }}>
                Transform product documentation into compelling executive pitches
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground uppercase tracking-widest font-light">
                Sample Data
              </Label>
              <Switch
                id="sample-toggle"
                checked={showSample}
                onCheckedChange={setShowSample}
              />
            </div>
          </div>
          <Separator className="bg-primary/40" />
        </header>

        {/* Main grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
          {/* Left Panel - Input */}
          <div className="space-y-6">
            {/* Document Upload Zone */}
            <Card className="border border-border shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm uppercase tracking-widest font-light text-foreground" style={{ letterSpacing: '0.1em' }}>
                  Product Documents
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground font-light" style={{ lineHeight: '1.8' }}>
                  Upload product documentation to inform pitch generation
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Drag and Drop Zone */}
                <div
                  onDrop={handleDrop}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border border-dashed p-8 text-center cursor-pointer transition-all duration-300 ${isDragOver ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-secondary/30'}`}
                >
                  <FiUpload className="w-5 h-5 mx-auto mb-3 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground font-light mb-2">
                    Drop your product documents here
                  </p>
                  <p className="text-xs text-muted-foreground/70 font-light mb-3">
                    or click to browse files
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <Badge variant="outline" className="text-xs font-light tracking-wider">PDF</Badge>
                    <Badge variant="outline" className="text-xs font-light tracking-wider">DOCX</Badge>
                    <Badge variant="outline" className="text-xs font-light tracking-wider">TXT</Badge>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.txt"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        handleFileUpload(e.target.files)
                        e.target.value = ''
                      }
                    }}
                  />
                </div>

                {/* Upload Progress */}
                {uploadingFiles.length > 0 && (
                  <div className="space-y-2">
                    {uploadingFiles.map((uf, i) => (
                      <div key={`${uf.name}-${i}`} className="flex items-center gap-3 px-3 py-2 bg-secondary/30 border border-border">
                        <FiFileText className="w-4 h-4 text-muted-foreground" />
                        <span className="text-xs font-light text-foreground flex-1 truncate">{uf.name}</span>
                        {uf.status === 'uploading' && <FiLoader className="w-3 h-3 animate-spin text-primary" />}
                        {uf.status === 'success' && <FiCheck className="w-3 h-3 text-primary" />}
                        {uf.status === 'error' && (
                          <span className="text-xs text-destructive font-light">{uf.error ?? 'Error'}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Uploaded Documents List */}
                {docsLoading && (
                  <div className="flex items-center gap-2 py-3">
                    <FiLoader className="w-3 h-3 animate-spin text-muted-foreground" />
                    <span className="text-xs text-muted-foreground font-light">Loading documents...</span>
                  </div>
                )}
                {docsError && (
                  <div className="flex items-center gap-2 py-2 text-xs text-destructive font-light">
                    <FiAlertCircle className="w-3 h-3" />
                    <span>{docsError}</span>
                  </div>
                )}
                {hasDocuments && (
                  <div className="space-y-1">
                    <p className="text-xs uppercase tracking-widest text-muted-foreground font-light mb-2" style={{ letterSpacing: '0.1em' }}>
                      Uploaded
                    </p>
                    {docList.map((doc, idx) => (
                      <div key={doc?.fileName ?? idx} className="flex items-center gap-3 px-3 py-2 border border-border/50 group hover:bg-secondary/20 transition-colors duration-200">
                        <FiFileText className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                        <span className="text-xs font-light text-foreground flex-1 truncate">{doc?.fileName ?? 'Unknown'}</span>
                        <FileTypeBadge ext={doc?.fileType ?? getFileExtension(doc?.fileName ?? '')} />
                        {doc?.status && doc.status !== 'active' && (
                          <Badge variant="outline" className="text-xs font-light">{doc.status}</Badge>
                        )}
                        <button
                          onClick={() => doc?.fileName && handleDeleteDoc(doc.fileName)}
                          className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 p-1 hover:text-destructive text-muted-foreground"
                          aria-label={`Remove ${doc?.fileName ?? 'document'}`}
                        >
                          <FiTrash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {!docsLoading && !hasDocuments && uploadingFiles.length === 0 && (
                  <p className="text-xs text-muted-foreground/60 font-light text-center py-2">
                    No documents uploaded yet
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Context Input */}
            <Card className="border border-border shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm uppercase tracking-widest font-light text-foreground" style={{ letterSpacing: '0.1em' }}>
                  Additional Context
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea
                  value={showSample ? 'Generate a compelling pitch for enterprise decision-makers, focusing on operational efficiency and ROI.' : context}
                  onChange={(e) => setContext(e.target.value)}
                  placeholder="Describe your target audience or key selling points to emphasize..."
                  className="min-h-[100px] text-sm font-light bg-background border-border focus:ring-ring resize-none"
                  style={{ lineHeight: '1.8' }}
                  disabled={showSample}
                />
                <Button
                  onClick={handleGenerate}
                  disabled={loading || showSample}
                  className="w-full bg-primary text-primary-foreground hover:bg-primary/90 transition-all duration-300 font-light tracking-widest text-xs uppercase shadow-sm"
                  style={{ letterSpacing: '0.15em' }}
                >
                  {loading ? (
                    <>
                      <FiLoader className="w-4 h-4 mr-2 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <FiSend className="w-4 h-4 mr-2" />
                      Generate Sales Pitch
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            {/* Agent Info */}
            <Card className="border border-border/50 shadow-sm">
              <CardContent className="py-4">
                <div className="flex items-center gap-3">
                  <div className={`w-2 h-2 rounded-full ${activeAgentId ? 'bg-primary animate-pulse' : 'bg-muted-foreground/40'}`} />
                  <div className="flex-1">
                    <p className="text-xs font-light text-foreground tracking-wide">Sales Pitch Agent</p>
                    <p className="text-xs text-muted-foreground/70 font-light">
                      {activeAgentId ? 'Processing request...' : 'Ready'}
                    </p>
                  </div>
                  <Badge variant="outline" className="text-xs font-light tracking-wider">
                    {activeAgentId ? 'Active' : 'Idle'}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Panel - Output */}
          <div className="space-y-6">
            {error && (
              <Card className="border border-destructive/30 shadow-sm">
                <CardContent className="py-4">
                  <div className="flex items-start gap-3">
                    <FiAlertCircle className="w-4 h-4 text-destructive mt-0.5 flex-shrink-0" />
                    <p className="text-sm text-destructive font-light">{error}</p>
                  </div>
                </CardContent>
              </Card>
            )}

            {!displayResult && !loading && (
              <Card className="border border-border shadow-sm">
                <CardContent className="py-16">
                  <div className="text-center">
                    <div className="w-12 h-12 mx-auto mb-4 border border-border/50 flex items-center justify-center">
                      <FiFileText className="w-5 h-5 text-muted-foreground/40" />
                    </div>
                    <p className="text-sm text-muted-foreground font-light tracking-wide mb-2">
                      Your sales pitch will appear here
                    </p>
                    <p className="text-xs text-muted-foreground/60 font-light" style={{ lineHeight: '1.8' }}>
                      Upload product documents and generate a pitch, or toggle sample data to preview
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {loading && (
              <Card className="border border-border shadow-sm">
                <CardContent className="py-16">
                  <div className="text-center">
                    <FiLoader className="w-6 h-6 mx-auto mb-4 animate-spin text-primary" />
                    <p className="text-sm text-muted-foreground font-light tracking-wide">
                      Crafting your executive pitch...
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {displayResult && !loading && (
              <>
                {/* Pitch Content */}
                <Card className="border border-border shadow-sm">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm uppercase tracking-widest font-light text-foreground" style={{ letterSpacing: '0.1em' }}>
                        Generated Pitch
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={handleCopy}
                          className="text-xs font-light tracking-wider text-muted-foreground hover:text-foreground h-8 px-3"
                        >
                          {copied ? (
                            <>
                              <FiCheck className="w-3 h-3 mr-1.5" />
                              Copied
                            </>
                          ) : (
                            <>
                              <FiCopy className="w-3 h-3 mr-1.5" />
                              Copy
                            </>
                          )}
                        </Button>
                        {!showSample && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleRegenerate}
                            disabled={loading}
                            className="text-xs font-light tracking-wider text-muted-foreground hover:text-foreground h-8 px-3"
                          >
                            <FiRefreshCw className="w-3 h-3 mr-1.5" />
                            Regenerate
                          </Button>
                        )}
                      </div>
                    </div>
                    {displayResult?.summary && (
                      <p className="text-xs text-muted-foreground font-light mt-1" style={{ lineHeight: '1.8' }}>
                        {displayResult.summary}
                      </p>
                    )}
                  </CardHeader>
                  <Separator />
                  <CardContent className="pt-6">
                    <ScrollArea className="max-h-[500px]">
                      {pitchContent ? (
                        <div
                          className="prose-sm text-foreground font-light"
                          style={{ lineHeight: '1.8' }}
                          dangerouslySetInnerHTML={{ __html: renderMarkdown(pitchContent) }}
                        />
                      ) : (
                        <p className="text-sm text-muted-foreground font-light">No pitch content available.</p>
                      )}
                    </ScrollArea>
                  </CardContent>
                </Card>

                {/* Value Propositions */}
                {valuePropositions.length > 0 && (
                  <Card className="border border-border shadow-sm">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm uppercase tracking-widest font-light text-foreground" style={{ letterSpacing: '0.1em' }}>
                        Value Propositions
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex flex-wrap gap-2">
                        {valuePropositions.map((vp: string, i: number) => (
                          <Badge key={i} variant="secondary" className="font-light tracking-wide text-xs px-3 py-1.5 bg-secondary text-secondary-foreground">
                            {vp}
                          </Badge>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Key Benefits */}
                {keyBenefits.length > 0 && (
                  <Card className="border border-border shadow-sm">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm uppercase tracking-widest font-light text-foreground" style={{ letterSpacing: '0.1em' }}>
                        Key Benefits
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        {keyBenefits.map((benefit: string, i: number) => (
                          <div key={i} className="flex items-center gap-3 py-1.5">
                            <div className="w-1 h-1 bg-primary flex-shrink-0" />
                            <span className="text-sm font-light text-foreground" style={{ lineHeight: '1.8' }}>{benefit}</span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Call to Action */}
                {callToAction && (
                  <Card className="border-l-2 border-l-primary border border-border shadow-sm">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm uppercase tracking-widest font-light text-foreground" style={{ letterSpacing: '0.1em' }}>
                        Call to Action
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm font-light text-foreground italic" style={{ lineHeight: '1.8' }}>
                        {callToAction}
                      </p>
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
