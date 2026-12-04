import { useMemo, useState } from 'react';
import { ArrowLeft, BarChart3, Users, Flag, Sparkles, FlaskConical, ShieldCheck, Plus, Save, Eye, Package, Settings } from 'lucide-react';

type Tab = 'overview' | 'users' | 'reports' | 'collectibles' | 'testing';
type Collectible = { name: string; rarity: string; price: number; chance: number; active: boolean };

const initial: Collectible[] = [
  { name: 'Бруно — базовый', rarity: 'Обычный', price: 99, chance: 55, active: true },
  { name: 'Бруно — ночной', rarity: 'Редкий', price: 299, chance: 25, active: true },
  { name: 'Лис — космонавт', rarity: 'Эпический', price: 699, chance: 15, active: true },
  { name: 'Старик в шляпе', rarity: 'Легендарный', price: 1999, chance: 5, active: false },
];

export default function StudioScreen({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState<Tab>('overview');
  const [items, setItems] = useState(initial);
  const [rolls, setRolls] = useState(1284);
  const [published, setPublished] = useState(false);
  const [preview, setPreview] = useState(false);
  const [badgeUser, setBadgeUser] = useState('username');
  const [badgeType, setBadgeType] = useState('verified');
  const totalChance = useMemo(() => items.filter(x => x.active).reduce((a, x) => a + x.chance, 0), [items]);
  const tabs: {id:Tab; label:string; icon:any}[] = [
    {id:'overview',label:'Обзор',icon:BarChart3},{id:'users',label:'Аккаунты',icon:Users},
    {id:'reports',label:'Жалобы',icon:Flag},{id:'collectibles',label:'Персонажи',icon:Package},
    {id:'testing',label:'Тестовая зона',icon:FlaskConical},
  ];
  return <div className="min-h-dvh bg-[#09090d] text-white">
    <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0c0b12]/95 backdrop-blur px-4 py-3">
      <div className="mx-auto flex max-w-5xl items-center gap-3">
        <button onClick={onBack} className="rounded-xl p-2 text-white/60 hover:bg-white/10" aria-label="Назад"><ArrowLeft size={20}/></button>
        <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><ShieldCheck className="text-violet-400" size={20}/><b>SOSOK Studio</b></div><p className="text-xs text-white/40">Административная и тестовая панель · макет управления</p></div>
        <span className="rounded-full border border-violet-400/30 bg-violet-400/10 px-2.5 py-1 text-[10px] text-violet-200">PREVIEW</span>
      </div>
    </header>
    <div className="mx-auto grid max-w-5xl gap-5 p-4 md:grid-cols-[210px_1fr]">
      <nav className="flex gap-2 overflow-x-auto md:flex-col md:overflow-visible">
        {tabs.map(({id,label,icon:Icon})=><button key={id} onClick={()=>setTab(id)} className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${tab===id?'bg-violet-500/20 text-violet-200 ring-1 ring-violet-400/30':'text-white/55 hover:bg-white/5'}`}><Icon size={17}/>{label}</button>)}
      </nav>
      <main className="min-w-0 space-y-4">
        {tab==='overview' && <>
          <div><h1 className="text-2xl font-semibold">Панель управления</h1><p className="mt-1 text-sm text-white/45">Сводка и быстрый доступ к инструментам SOSOK</p></div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[['Пользователи','—'],['Сообщения','—'],['Жалобы','—'],['Прокрутки',rolls.toLocaleString('ru-RU')]].map(([a,b])=><div key={a} className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"><p className="text-xs text-white/45">{a}</p><p className="mt-2 text-2xl font-semibold">{b}</p></div>)}</div>
          <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"><h2 className="font-semibold">Быстрые действия</h2><div className="mt-3 grid gap-2 sm:grid-cols-2"><button onClick={()=>setTab('collectibles')} className="rounded-xl bg-violet-500/15 p-3 text-left text-sm text-violet-100"> <Sparkles className="mb-2" size={18}/>Редактор персонажей</button><button onClick={()=>setTab('testing')} className="rounded-xl bg-white/5 p-3 text-left text-sm"><FlaskConical className="mb-2" size={18}/>Открыть тестовую зону</button></div></section>
          <p className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-5 text-amber-100/70">Показатели пока демонстрационные. Подключение реальных данных и серверные права администратора настраиваются отдельно в Supabase.</p>
        </>}
        {tab==='users' && <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"><h1 className="text-xl font-semibold">Управление аккаунтами</h1><p className="mt-2 text-sm text-white/45">Здесь будет поиск пользователей, блокировка, проверка профилей и назначение значков. Пока доступен макет назначения значков.</p><div className="mt-5 grid gap-3 sm:grid-cols-2"><label className="text-xs text-white/55">Имя пользователя<input value={badgeUser} onChange={e=>setBadgeUser(e.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white"/></label><label className="text-xs text-white/55">Значок<select value={badgeType} onChange={e=>setBadgeType(e.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-[#17151e] px-3 py-3 text-sm text-white"><option value="verified">Обычная верификация — белый круг</option><option value="admin">Администратор — красный значок</option><option value="none">Снять значок</option></select></label></div><button onClick={()=>alert('Это демонстрация интерфейса. Назначение значка подключим к защищённой админ-функции Supabase.')} className="mt-3 rounded-xl bg-violet-500 px-4 py-3 text-sm font-medium">Применить в тестовом макете</button></section>}
        {tab==='reports' && <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"><h1 className="text-xl font-semibold">Жалобы</h1><p className="mt-2 text-sm text-white/45">Раздел очереди обращений. Реальные жалобы появятся после подключения формы жалоб и таблицы reports.</p><div className="mt-5 rounded-xl border border-dashed border-white/15 p-8 text-center text-sm text-white/35"><Flag className="mx-auto mb-2" size={22}/>Пока нет подключённых обращений</div></section>}
        {tab==='collectibles' && <section className="space-y-3"><div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-xl font-semibold">Редактор персонажей</h1><p className="mt-1 text-sm text-white/45">Редкость, цена, шансы выпадения и публикация</p></div><button onClick={()=>setItems(v=>[...v,{name:'Новый персонаж',rarity:'Обычный',price:99,chance:0,active:false}])} className="flex items-center gap-2 rounded-xl bg-violet-500 px-3 py-2.5 text-sm"><Plus size={16}/>Добавить</button></div>
          {items.map((item,i)=><div key={i} className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><input value={item.name} onChange={e=>setItems(v=>v.map((x,j)=>j===i?{...x,name:e.target.value}:x))} className="min-w-0 flex-1 bg-transparent font-medium outline-none"/><label className="flex items-center gap-2 text-xs text-white/55"><input type="checkbox" checked={item.active} onChange={e=>setItems(v=>v.map((x,j)=>j===i?{...x,active:e.target.checked}:x))}/>Активен</label></div><div className="mt-3 grid grid-cols-3 gap-2"><label className="text-[11px] text-white/45">Редкость<select value={item.rarity} onChange={e=>setItems(v=>v.map((x,j)=>j===i?{...x,rarity:e.target.value}:x))} className="mt-1 w-full rounded-lg bg-[#17151e] p-2 text-xs text-white"><option>Обычный</option><option>Редкий</option><option>Эпический</option><option>Легендарный</option></select></label><label className="text-[11px] text-white/45">Цена, ₽<input type="number" value={item.price} onChange={e=>setItems(v=>v.map((x,j)=>j===i?{...x,price:+e.target.value}:x))} className="mt-1 w-full rounded-lg bg-black/30 p-2 text-xs text-white"/></label><label className="text-[11px] text-white/45">Шанс, %<input type="number" min="0" max="100" value={item.chance} onChange={e=>setItems(v=>v.map((x,j)=>j===i?{...x,chance:+e.target.value}:x))} className="mt-1 w-full rounded-lg bg-black/30 p-2 text-xs text-white"/></label></div></div>)}
          <div className="rounded-xl border border-violet-400/20 bg-violet-400/5 p-3 text-sm">Сумма активных шансов: <b>{totalChance}%</b> · Счётчик прокруток: <b>{rolls.toLocaleString('ru-RU')}</b></div><div className="flex flex-wrap gap-2"><button onClick={()=>setPreview(true)} className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm"><Eye size={16}/>Предпросмотр в Messenger</button><button onClick={()=>setPublished(true)} className="flex items-center gap-2 rounded-xl bg-violet-500 px-4 py-3 text-sm"><Save size={16}/>Опубликовать макет</button></div>{published&&<p className="text-xs text-emerald-300">Макет отмечен как опубликованный локально. Реальная публикация требует серверного подключения.</p>}{preview&&<div className="rounded-2xl border border-violet-400/20 p-4"><div className="flex items-center justify-between"><b>Предпросмотр Messenger</b><button onClick={()=>setPreview(false)} className="text-xs text-white/50">Закрыть</button></div><div className="mt-3 grid grid-cols-2 gap-2">{items.filter(x=>x.active).map(x=><div key={x.name} className="rounded-xl bg-white/5 p-3"><div className="mb-2 flex h-16 items-center justify-center rounded-lg bg-gradient-to-br from-violet-900/50 to-black"><Sparkles className="text-violet-300"/></div><p className="text-sm">{x.name}</p><p className="text-xs text-white/45">{x.rarity} · {x.price} ₽</p></div>)}</div></div>}</section>}
        {tab==='testing' && <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"><h1 className="text-xl font-semibold">Тестовая зона</h1><p className="mt-1 text-sm text-white/45">Проверяйте идеи до публикации в основном Messenger.</p><div className="mt-4 rounded-xl bg-black/20 p-4"><div className="flex items-center gap-2 font-medium"><FlaskConical className="text-violet-300" size={18}/>Песочница прокруток</div><p className="mt-2 text-sm text-white/50">Тестовый счётчик можно увеличивать, не затрагивая реальные аккаунты.</p><p className="my-4 text-3xl font-semibold tabular-nums">{rolls.toLocaleString('ru-RU')}</p><button onClick={()=>setRolls(x=>x+1)} className="rounded-xl bg-violet-500 px-4 py-3 text-sm">Сделать тестовую прокрутку</button></div><div className="mt-3 rounded-xl border border-white/10 p-4 text-sm text-white/55"><Settings className="mb-2" size={18}/>Тестовые сообщения и функции будут изолированы от обычных пользователей после настройки серверных флагов.</div></section>}
      </main>
    </div>
  </div>;
}
