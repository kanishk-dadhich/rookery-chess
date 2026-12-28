import { Bot, Check, ChevronDown, Clock3, Globe2, Laptop, Link2, LoaderCircle, Play, Swords, UsersRound } from 'lucide-react'
import { agents, botPlayer, opponentAgent, timeOptions, times, timeText } from '../shared/model.ts'
import type { Mode, Setup, Side } from '../shared/model.ts'
import { Avatar, Sprig } from './common.tsx'
import { Piece } from './Piece.tsx'

export function SetupPanel({ setup, change, start, join, busy }: {
  setup: Setup, change:(value:Setup)=>void, start:()=>void, join:()=>void, busy:boolean
}) {
  function set(update:Partial<Setup>) { change({ ...setup,...update }) }
  const friend = ['online','local'].includes(setup.mode)
  const bots = setup.mode === 'bots'
  const modes = [
    { value:'solo', name:'vs AI', Icon:Bot },
    { value:'online', name:'vs Friend', Icon:UsersRound },
    { value:'bots', name:'AI vs AI', Icon:Swords },
  ] as const
  function chooseMode(mode:Mode) {
    if (mode === setup.mode || mode === 'online' && friend) return
    set({ mode, side:'w', time:mode === 'bots' ? 'none' : setup.mode === 'bots' ? '10' : setup.time })
  }
  return <section className="panel setup-panel" aria-labelledby="new-title">
    <div className="panel-heading"><h1 id="new-title">New game</h1><Sprig/></div>
    <div className="options modes" role="group" aria-label="Game mode">
      {modes.map(({ value, name, Icon }) => <button type="button" key={value}
        aria-pressed={value === 'online' ? friend : setup.mode === value}
        onClick={() => chooseMode(value)}><Icon strokeWidth={1.85}/><span>{name}</span></button>)}
    </div>
    <div className="setup-fields">
      {friend ? <fieldset><legend>Play together</legend>
        <div className="options pair">
          <button aria-pressed={setup.mode === 'online'} onClick={()=>set({mode:'online'})}><Globe2/>Online</button>
          <button aria-pressed={setup.mode === 'local'} onClick={()=>set({mode:'local'})}><Laptop/>Same device</button>
        </div>
      </fieldset> : <fieldset>
        <legend>{bots ? 'Matchup' : 'Choose opponent'}</legend>
        {bots ? <div className="matchup">
          <span><Avatar person={botPlayer(setup.agent)}/>{setup.agent}</span>
          <span className="versus">vs</span>
          <span><Avatar person={botPlayer(opponentAgent(setup.agent))}/>{opponentAgent(setup.agent)}</span>
        </div> :
        <div className="options pair opponents">{agents.map(agent=>
          <button key={agent} aria-pressed={setup.agent===agent} onClick={() => set({agent})}>
            <Avatar person={botPlayer(agent)}/>{agent}
            {setup.agent===agent && <Check className="choice-check"/>}
          </button>)}
        </div>}
      </fieldset>}
      <fieldset><legend>{bots ? setup.agent + ' plays as' : setup.mode === 'local' ? 'Guest plays as' : 'Play as'}</legend>
        <div className="options side">
          {(['w','random','b'] as Side[]).map((value,i)=><button type="button" key={value}
            aria-pressed={setup.side===value} onClick={()=>set({side:value})}>
            <Piece type="k" color={value}/>{['White','Random','Black'][i]}
          </button>)}
        </div>
      </fieldset>
      <label className="field time-field">
        <span>Time control</span>
        <div className="select-field">
          <Clock3/><span>{timeText(setup.time)}</span>
          {setup.time !== 'none' && <span className="speed">{times[setup.time].label}</span>}<ChevronDown/>
          <select aria-label="Time control" value={setup.time} onChange={e=>set({time:e.target.value as Setup['time']})}>
            {timeOptions.map(key=><option key={key} value={key}>{timeText(key)}{key!=='none'?' · '+times[key].label:''}</option>)}
          </select>
        </div>
      </label>
    </div>
    <button className="primary wide-button create" onClick={start} disabled={busy}>
      {busy ? <LoaderCircle className="spin"/> : <Play fill="currentColor" strokeWidth={1.6}/>}
      {setup.mode === 'local' ? 'Start game' : 'Create game'}
    </button>
    <button className="text-button join-with-link" onClick={join}><Link2/>Join with a link</button>
  </section>
}

