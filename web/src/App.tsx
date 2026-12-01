import { useEffect, useState } from 'react'
import { AsnTab } from './components/AsnTab'
import { ErrorBox, Loading } from './components/common'
import { CompositionTab } from './components/CompositionTab'
import { FacilitiesTab } from './components/FacilitiesTab'
import { FacilityPeersTab } from './components/FacilityPeersTab'
import { Footer } from './components/Footer'
import { IxPicker } from './components/IxPicker'
import { OverlapTab } from './components/OverlapTab'
import { OverviewTab } from './components/OverviewTab'
import { loadFacs, loadIndex, loadMeta, loadNets, useIxDetails, useResource } from './data/load'
import { ThemeToggle } from './components/ThemeToggle'
import { IxOrderProvider } from './components/ixOrder'
import { parseUrlState, serializeUrlState } from './lib/urlState'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'overlap', label: 'Overlap' },
  { id: 'composition', label: 'Composition' },
  { id: 'facilities', label: 'Facilities' },
  { id: 'facpeers', label: 'Facility peers' },
  { id: 'asn', label: 'My ASN' },
] as const

type TabId = (typeof TABS)[number]['id']

const NEEDS_NETS: ReadonlySet<TabId> = new Set(['overlap', 'composition', 'facpeers', 'asn'])
/** Tabs with something to show before any IX is selected. */
const WORKS_WITHOUT_IX: ReadonlySet<TabId> = new Set(['facpeers', 'asn'])

const isTab = (t: string | null): t is TabId => TABS.some((x) => x.id === t)

function initialState() {
  const s = parseUrlState(window.location.search)
  return { ix: s.ix, fac: s.fac, asn: s.asn, tab: isTab(s.tab) ? s.tab : ('overview' as TabId) }
}

function App() {
  const [init] = useState(initialState)
  const [selected, setSelected] = useState<number[]>(init.ix)
  const [facIds, setFacIds] = useState<number[]>(init.fac)
  const [asn, setAsn] = useState<number | null>(init.asn)
  const [tab, setTab] = useState<TabId>(init.tab)

  const index = useResource(loadIndex)
  const meta = useResource(loadMeta)
  const nets = useResource(loadNets, NEEDS_NETS.has(tab))
  const facs = useResource(loadFacs, tab === 'facpeers')
  const details = useIxDetails(selected)

  useEffect(() => {
    const qs = serializeUrlState({ ix: selected, fac: facIds, asn, tab: tab === 'overview' ? null : tab })
    const url = `${window.location.pathname}${qs}${window.location.hash}`
    if (url !== `${window.location.pathname}${window.location.search}${window.location.hash}`)
      window.history.replaceState(window.history.state, '', url)
  }, [selected, facIds, asn, tab])

  const ready = details.loading.length === 0
  const ixs = details.ixs

  function body() {
    if (!WORKS_WITHOUT_IX.has(tab) && selected.length === 0)
      return <p className="note callout">Search above and select one or more IXs to compare.</p>
    if (!ready) return <Loading what={`IX data (${details.loading.join(', ')})`} />
    if (!WORKS_WITHOUT_IX.has(tab) && ixs.length === 0) return null
    switch (tab) {
      case 'overview':
        return <OverviewTab ixs={ixs} />
      case 'overlap':
        return <OverlapTab ixs={ixs} nets={nets} />
      case 'facilities':
        return <FacilitiesTab ixs={ixs} />
      case 'facpeers':
        if (facs.status === 'error') return <ErrorBox>Could not load facility data: {facs.error}</ErrorBox>
        if (facs.status !== 'ok') return <Loading what="facility data (facs.json, ~1 MB)" />
        return (
          <FacilityPeersTab ixs={ixs} nets={nets} facs={facs.value} selected={facIds} onChange={setFacIds} />
        )
      case 'composition':
      case 'asn':
        if (nets.status === 'error') return <ErrorBox>Could not load network data: {nets.error}</ErrorBox>
        if (nets.status !== 'ok') return <Loading what="network data (nets.json, ~4 MB)" />
        return tab === 'composition' ? (
          <CompositionTab ixs={ixs} nets={nets.value} />
        ) : (
          <AsnTab ixs={ixs} nets={nets.value} asn={asn} onAsnChange={setAsn} />
        )
    }
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-title">
          <h1>
            <a href={import.meta.env.BASE_URL} className="home-link">
              IXP Compare
            </a>
          </h1>
          <span className="muted small">Compare Internet Exchanges using PeeringDB data</span>
        </div>
        <ThemeToggle />
      </header>

      {index.status === 'loading' && <Loading what="IX index" />}
      {index.status === 'error' && <ErrorBox>Could not load the IX index: {index.error}</ErrorBox>}
      {meta.status === 'error' && <ErrorBox>Could not load export metadata: {meta.error}</ErrorBox>}
      {index.status === 'ok' && <IxPicker index={index.value} selected={selected} onChange={setSelected} />}

      {details.errors.map((e) => (
        <ErrorBox key={e.id}>
          IX {e.id}: {e.error}
        </ErrorBox>
      ))}

      <nav className="tabs" role="tablist" aria-label="Views">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? 'tab active' : 'tab'}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <main className="panel" role="tabpanel" aria-label={TABS.find((t) => t.id === tab)?.label}>
        <IxOrderProvider ids={selected}>{body()}</IxOrderProvider>
      </main>

      <Footer meta={meta} />
    </div>
  )
}

export default App
