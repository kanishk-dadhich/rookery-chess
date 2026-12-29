import { BookOpen, ChartNoAxesCombined, ChevronDown, History, Settings, Swords, Volume2, VolumeX } from 'lucide-react'
import { ActionButton, Avatar } from './common.tsx'
import type { Profile } from '../shared/model.ts'

export type ModalName = 'history' | 'learn' | 'settings' | 'profile' | 'join' | 'new' | 'share' | 'moves' | 'resign' | 'draw' | 'stop' | 'analysis'

export function Header({profile, sound, toggle, home, show, modal, analyzing}: {
  profile: Profile, sound: boolean, toggle:()=>void, home:()=>void, show:(value:ModalName)=>void, modal:ModalName|null, analyzing:boolean
}) {
  return <header className="header">
    <div className="header-body">
      <button className="brand" onClick={home} aria-label="Rookery Chess home">
        <img src="./favicon.svg" alt="" width="42" height="46"/>Rookery
      </button>
      <nav aria-label="Main">
        <button className="nav-play" aria-current={!analyzing&&!['history','learn','analysis'].includes(modal??'')?'page':undefined} onClick={home}>
          <Swords/>Play
        </button>
        <button aria-current={modal==='history'?'page':undefined} onClick={()=>show('history')} title="My games" aria-label="My games">
          <History/><span>My games</span>
        </button>
        <button aria-current={modal==='analysis'||analyzing&&!modal?'page':undefined} onClick={()=>show('analysis')} title="Analysis" aria-label="Analysis">
          <ChartNoAxesCombined/><span>Analysis</span>
        </button>
        <button aria-current={modal==='learn'?'page':undefined} onClick={()=>show('learn')} title="How to play" aria-label="How to play">
          <BookOpen/><span>How to play</span>
        </button>
      </nav>
      <div className="header-actions">
        <ActionButton label={sound?'Mute sound':'Enable sound'} onClick={toggle} className="sound">
          {sound ? <Volume2/> : <VolumeX/>}
        </ActionButton>
        <ActionButton label="Settings" onClick={()=>show('settings')}><Settings/></ActionButton>
        <span className="divider"/>
        <button className="profile-button" onClick={()=>show('profile')} aria-label="Guest profile">
          <Avatar person={profile}/><span>{profile.name}</span><ChevronDown/>
        </button>
      </div>
    </div>
  </header>
}

