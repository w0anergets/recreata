import React, { useState } from 'react';

const LandingPage: React.FC<{ onEnter: () => void }> = ({ onEnter }) => {
  const [activeFAQ, setActiveFAQ] = useState<number | null>(null);
  const [activeModal, setActiveModal] = useState<'privacy' | 'terms' | 'status' | null>(null);

  const toggleFAQ = (index: number) => {
    setActiveFAQ(activeFAQ === index ? null : index);
  };

  const objections = [
    { q: "Тексты будут сухими и «роботскими»?", a: "Нет. RE:CREATA использует движок «Style Transfer». Он анализирует ваши предыдущие посты, файлы и стиль общения, копируя ваш Tone of Voice, сленг и структуру предложений. Подписчики не заметят подмены." },
    { q: "Это безопасно для моего канала?", a: "Абсолютно. Мы используем официальный Telegram Bot API. Это тот же метод, которым пользуются все верифицированные боты (Controller Bot и др.). Мы никогда не запрашиваем пароль от вашего личного аккаунта." },
    { q: "А что с видео и кружочками?", a: "Автопостинг умеет репостить видео, сохраняя их качество. В редакторе вы также можете загружать видео, и ИИ учтет их контекст при написании текста. Видео — это часть контента, мы это понимаем." },
    { q: "У меня нет фирменного стиля.", a: "Не проблема. Воспользуйтесь функцией «Авто-Анализ». Загрузите 5-10 картинок, которые вам нравятся (из Pinterest или других каналов), и ИИ мгновенно создаст уникальный промпт для генерации обложек в этом стиле." },
    { q: "Это дороже, чем нанять SMM-щика?", a: "Средний SMM-специалист стоит от 30 000 руб/мес. RE:CREATA стоит 0 рублей для старта. Вы платите только за использование ресурсов ИИ (копейки), получая полную автономию." },
    { q: "Справится ли он со сложной нишей (B2B/Медицина)?", a: "Да. Для этого мы внедрили «Базу Знаний». Загрузите PDF-файлы, регламенты или статьи компании. ИИ будет сверять каждый факт с вашими документами перед написанием." },
    { q: "А если ИИ выдумает факты (галлюцинации)?", a: "См. пункт выше. При наличии Базы Знаний риск галлюцинаций сводится к нулю. Плюс, у вас всегда есть предпросмотр перед публикацией в режиме «Полуавтомат»." },
    { q: "Можно ли редактировать посты вручную?", a: "Конечно. Вы имеете полный контроль. Используйте вкладку «Редактор», чтобы поправить любое слово или перегенерировать картинку перед тем, как нажать «Отправить»." },
    { q: "Насколько это быстро?", a: "Написание поста + генерация уникальной картинки занимает 15-30 секунд. У человека на это уходит от 40 минут до 2 часов. Скорость — ваше конкурентное преимущество." },
    { q: "Нужны ли технические навыки?", a: "Нет. Если вы умеете пользоваться Telegram, вы справитесь. Интерфейс создан для креаторов и предпринимателей, а не для программистов. Все настраивается в 2 клика." }
  ];

  const useCases = [
      { title: "Стоматология", text: "Статьи о здоровье зубов каждый день", icon: "fa-tooth" },
      { title: "Парк Развлечений", text: "Самые весёлые фото с аттракционов", icon: "fa-ticket" },
      { title: "Производство", text: "Ежедневные отчеты о продукции", icon: "fa-industry" },
      { title: "IT Студия", text: "Экспертная позиция в кодинге", icon: "fa-code" },
      { title: "Недвижимость", text: "Обзоры элитных квартир", icon: "fa-building" },
      { title: "Крипто-Канал", text: "Анализ рынка 24/7", icon: "fa-bitcoin" },
      { title: "Ресторан", text: "Аппетитные фото нового меню", icon: "fa-utensils" },
      { title: "Фитнес Тренер", text: "Мотивация и советы по питанию", icon: "fa-dumbbell" },
      { title: "Автоподбор", text: "Честные обзоры вторичного рынка", icon: "fa-car" },
      { title: "Юрист", text: "Разбор сложных кейсов простым языком", icon: "fa-scale-balanced" },
  ];

  const tariffs = [
      { name: "Старт", price: "3 000", posts: "30", brands: "1 Бренд", features: ["Генерация обложек", "Автопостинг", "Базовая поддержка"], color: "border-white/10" },
      { name: "Смарт", price: "6 000", posts: "150", brands: "1 Бренд", features: ["Приоритетная генерация", "Режим «Рерайтер»", "Расширенная База Знаний"], color: "border-indigo-500 shadow-[0_0_30px_rgba(99,102,241,0.3)] bg-indigo-900/10 scale-105" },
      { name: "Стар", price: "25 000", posts: "1000", brands: "Мульти-бренд", features: ["Персональный менеджер", "API Доступ", "White Label"], color: "border-white/10" },
  ];

  const renderModal = () => {
      if (!activeModal) return null;
      let title = "";
      let content = "";
      
      switch(activeModal) {
          case 'privacy':
              title = "Политика Конфиденциальности";
              content = "Мы уважаем вашу приватность. Мы собираем только те данные, которые необходимы для функционирования сервиса (ID Telegram, загруженные файлы). Мы не передаем ваши данные третьим лицам. Ваши документы из Базы Знаний используются исключительно для генерации контента в рамках вашего аккаунта.";
              break;
          case 'terms':
              title = "Публичная Оферта";
              content = "Используя сервис RE:CREATA, вы соглашаетесь с условиями использования. Сервис предоставляется «как есть». Мы не несем ответственности за содержание, сгенерированное нейросетью. Вы обязаны проверять посты перед публикацией на соответствие законодательству РФ.";
              break;
          case 'status':
              title = "Статус API";
              content = "Все системы работают в штатном режиме.\n\nTelegram API: Online\nGemini AI: Online\nImage Gen: Online\n\nСреднее время ответа: 1.2 сек.";
              break;
      }

      return (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in" onClick={() => setActiveModal(null)}>
              <div className="bg-[#121212] border border-white/10 rounded-2xl w-full max-w-lg p-8 shadow-2xl relative" onClick={e => e.stopPropagation()}>
                  <button onClick={() => setActiveModal(null)} className="absolute top-4 right-4 text-zinc-500 hover:text-white"><i className="fa-solid fa-xmark text-xl"></i></button>
                  <h3 className="text-2xl font-bold mb-4">{title}</h3>
                  <p className="text-zinc-400 text-sm leading-relaxed whitespace-pre-line">{content}</p>
              </div>
          </div>
      );
  };

  return (
    <div className="fixed inset-0 z-[999] bg-[#050505] text-white overflow-y-auto overflow-x-hidden selection:bg-indigo-500/30 selection:text-white font-sans scroll-smooth">
      {renderModal()}
      {/* Noise Texture Overlay */}
      <div className="fixed inset-0 pointer-events-none opacity-[0.04] z-[1]" style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")` }}></div>

      {/* Nav */}
      <nav className="fixed top-0 w-full z-50 px-6 py-6 flex justify-between items-center mix-blend-difference backdrop-blur-sm bg-black/10">
        <div className="text-xl font-bold tracking-tighter flex items-center gap-2">RE:CREATA <span className="text-[10px] bg-white text-black px-1.5 rounded font-bold">BETA</span></div>
        <button onClick={onEnter} className="bg-white text-black px-6 py-2 rounded-full font-bold text-xs uppercase tracking-wide hover:scale-105 transition-transform shadow-[0_0_20px_rgba(255,255,255,0.3)]">
          Войти в App
        </button>
      </nav>

      {/* HERO SECTION */}
      <section className="relative min-h-screen flex flex-col items-center justify-center text-center px-4 pt-20 pb-20">
        {/* Background Gradients */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-indigo-600/20 rounded-full blur-[120px] animate-pulse-slow pointer-events-none"></div>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] bg-purple-600/10 rounded-full blur-[100px] animate-pulse pointer-events-none delay-75"></div>

        <div className="relative z-10 max-w-5xl mx-auto space-y-8 animate-fade-in">
          <div className="inline-block px-4 py-1.5 rounded-full border border-white/10 bg-white/5 text-[10px] uppercase tracking-[0.2em] text-zinc-400 mb-4 backdrop-blur-md">
            Будущее контент-мейкинга
          </div>
          <h1 className="text-5xl md:text-8xl font-bold tracking-tighter leading-[0.9] text-transparent bg-clip-text bg-gradient-to-b from-white via-white to-zinc-600 uppercase">
            Полная автоматизация<br />канала в TG
          </h1>
          <p className="text-lg md:text-xl text-zinc-400 max-w-2xl mx-auto leading-relaxed font-light">
            Первый полностью автономный AI-редактор для Telegram. <br className="hidden md:block"/>
            Он пишет, рисует, планирует и публикует. Вы — управляете.
          </p>
          
          <div className="pt-10">
            <button onClick={onEnter} className="group relative px-10 py-5 bg-white text-black rounded-full font-bold text-lg overflow-hidden transition-all hover:pr-14 hover:shadow-[0_0_40px_rgba(255,255,255,0.4)]">
              <span className="relative z-10">Начать Бесплатно</span>
              <span className="absolute right-5 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-x-2 group-hover:translate-x-0">→</span>
              <div className="absolute inset-0 bg-indigo-50 opacity-0 group-hover:opacity-100 transition-opacity mix-blend-overlay"></div>
            </button>
            <p className="text-xs text-zinc-600 mt-6 uppercase tracking-widest">Карта не требуется • Моментальный старт</p>
          </div>
        </div>

        {/* Scroll Indicator */}
        <div className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center gap-3 opacity-30 animate-bounce">
          <span className="text-[9px] uppercase tracking-[0.3em]">Scroll</span>
          <div className="w-px h-16 bg-gradient-to-b from-white to-transparent"></div>
        </div>
      </section>

      {/* COMPARISON SECTION */}
      <section className="py-32 px-4 relative z-10 border-t border-white/5 bg-black/40 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
             <h2 className="text-3xl md:text-5xl font-bold mb-4 uppercase">Выгоднее в 50 раз</h2>
             <p className="text-zinc-500">Сравните эффективность целого отдела и одного алгоритма.</p>
          </div>
          
          <div className="grid md:grid-cols-2 gap-8">
            {/* OLD WAY */}
            <div className="p-10 rounded-[2rem] border border-white/5 bg-[#0a0a0a] relative overflow-hidden group hover:border-red-500/20 transition-colors duration-500">
              <div className="absolute top-6 right-6 opacity-20 group-hover:opacity-50 transition-opacity"><i className="fa-solid fa-users-slash text-5xl text-red-500"></i></div>
              <h3 className="text-2xl font-bold text-zinc-300 mb-2 group-hover:text-red-400 transition-colors">SMM Отдел</h3>
              <div className="h-px w-20 bg-red-500/30 my-6"></div>
              <ul className="space-y-6 text-zinc-400 text-sm">
                <li className="flex gap-4 items-start">
                    <div className="w-6 h-6 rounded-full bg-red-500/10 flex items-center justify-center flex-shrink-0 mt-0.5"><i className="fa-solid fa-xmark text-red-500 text-xs"></i></div>
                    <div><span className="block text-white font-medium">Копирайтер: 40,000₽</span> Медленно, выгорает, срывает дедлайны.</div>
                </li>
                <li className="flex gap-4 items-start">
                    <div className="w-6 h-6 rounded-full bg-red-500/10 flex items-center justify-center flex-shrink-0 mt-0.5"><i className="fa-solid fa-xmark text-red-500 text-xs"></i></div>
                    <div><span className="block text-white font-medium">Дизайнер: 50,000₽</span> Использует стоковые фото, долго делает правки.</div>
                </li>
                <li className="flex gap-4 items-start">
                    <div className="w-6 h-6 rounded-full bg-red-500/10 flex items-center justify-center flex-shrink-0 mt-0.5"><i className="fa-solid fa-xmark text-red-500 text-xs"></i></div>
                    <div><span className="block text-white font-medium">Менеджер: 60,000₽</span> Требует постоянного контроля и мотивации.</div>
                </li>
                <li className="pt-4 border-t border-white/5 flex justify-between items-center text-red-400 font-mono">
                    <span>ИТОГО:</span>
                    <span className="text-xl font-bold">~150,000₽ / мес</span>
                </li>
              </ul>
            </div>

            {/* NEW WAY */}
            <div className="p-10 rounded-[2rem] border border-indigo-500/30 bg-indigo-900/10 relative overflow-hidden group hover:border-indigo-400/50 transition-colors duration-500 shadow-[0_0_50px_-20px_rgba(99,102,241,0.2)]">
              <div className="absolute top-6 right-6"><i className="fa-solid fa-microchip text-5xl text-indigo-500 animate-pulse-slow"></i></div>
              <h3 className="text-2xl font-bold text-white mb-2">RE:CREATA</h3>
              <div className="h-px w-20 bg-indigo-500 my-6"></div>
              <ul className="space-y-6 text-zinc-300 text-sm">
                <li className="flex gap-4 items-start">
                    <div className="w-6 h-6 rounded-full bg-indigo-500/20 flex items-center justify-center flex-shrink-0 mt-0.5"><i className="fa-solid fa-check text-indigo-400 text-xs"></i></div>
                    <div><span className="block text-white font-medium">AI Редактор</span> Мгновенно, 24/7, в идеальном Tone of Voice.</div>
                </li>
                <li className="flex gap-4 items-start">
                    <div className="w-6 h-6 rounded-full bg-indigo-500/20 flex items-center justify-center flex-shrink-0 mt-0.5"><i className="fa-solid fa-check text-indigo-400 text-xs"></i></div>
                    <div><span className="block text-white font-medium">AI Арт-Директор</span> Уникальный визуал, неотличимый от работы профи.</div>
                </li>
                <li className="flex gap-4 items-start">
                    <div className="w-6 h-6 rounded-full bg-indigo-500/20 flex items-center justify-center flex-shrink-0 mt-0.5"><i className="fa-solid fa-check text-indigo-400 text-xs"></i></div>
                    <div><span className="block text-white font-medium">Авто-Пилот</span> Мониторит инфоповоды и переписывает новости.</div>
                </li>
                <li className="pt-4 border-t border-indigo-500/30 flex justify-between items-center text-indigo-300 font-mono">
                    <span>ИТОГО:</span>
                    <span className="text-xl font-bold text-white">от 3 000₽</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES SECTION */}
      <section className="py-32 px-4 relative overflow-hidden">
        {/* Decorative elements */}
        <div className="absolute left-0 top-1/3 w-64 h-64 bg-indigo-600/10 blur-[100px]"></div>
        <div className="absolute right-0 bottom-1/3 w-64 h-64 bg-pink-600/10 blur-[100px]"></div>

        <div className="max-w-7xl mx-auto relative z-10">
           <div className="mb-24 md:flex justify-between items-end">
             <div className="max-w-2xl">
                 <h2 className="text-4xl md:text-7xl font-bold tracking-tight mb-6 leading-tight">АВТОМАТИЗАЦИЯ<br/><span className="text-zinc-600">С ДУШОЙ.</span></h2>
                 <p className="text-zinc-400 text-lg">Мы решили главную проблему нейросетей: безликость. RE:CREATA изучает ДНК вашего бренда перед тем, как написать первое слово.</p>
             </div>
             <div className="hidden md:block">
                 <i className="fa-solid fa-arrow-down text-4xl text-zinc-700 animate-bounce"></i>
             </div>
           </div>

           <div className="grid md:grid-cols-3 gap-6">
              {[
                { title: "Умный Рерайт", desc: "Следит за каналами-донорами. Переписывает новости, сохраняя суть, но меняя подачу под вас.", icon: "fa-pen-fancy", color: "from-blue-500 to-indigo-500" },
                { title: "Визуальный Код", desc: "Загрузите мудборд. ИИ будет генерировать обложки, которые выглядят так, будто их рисовал ваш штатный художник.", icon: "fa-palette", color: "from-purple-500 to-pink-500" },
                { title: "База Знаний", desc: "Загрузите PDF компании. ИИ будет сверять каждый факт с вашими документами. Никаких галлюцинаций.", icon: "fa-brain", color: "from-emerald-500 to-teal-500" }
              ].map((f, i) => (
                <div key={i} className="min-h-[320px] bg-white/[0.03] border border-white/10 rounded-2xl p-8 flex flex-col justify-between hover:bg-white/[0.07] transition-all hover:-translate-y-2 duration-300 group">
                   <div className={`w-14 h-14 bg-gradient-to-br ${f.color} rounded-2xl flex items-center justify-center text-2xl shadow-lg text-white`}>
                     <i className={`fa-solid ${f.icon}`}></i>
                   </div>
                   <div>
                     <h4 className="text-2xl font-bold mb-3 group-hover:text-white transition-colors">{f.title}</h4>
                     <p className="text-sm text-zinc-400 leading-relaxed group-hover:text-zinc-300">{f.desc}</p>
                   </div>
                </div>
              ))}
           </div>
        </div>
      </section>

      {/* USE CASES SECTION (Animated) */}
      <section className="py-20 bg-black/50 border-y border-white/5 overflow-hidden">
          <div className="text-center mb-12">
               <h2 className="text-2xl font-bold uppercase tracking-widest text-zinc-400">Кому нужна RE:CREATA?</h2>
          </div>
          <div className="relative w-full">
              <div className="flex gap-6 animate-marquee whitespace-nowrap w-max">
                  {[...useCases, ...useCases].map((uc, i) => (
                      <div key={i} className="w-80 h-40 bg-white/5 border border-white/10 rounded-2xl p-6 flex flex-col justify-center gap-3 hover:bg-white/10 transition-colors shrink-0">
                          <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-indigo-400">
                                  <i className={`fa-solid ${uc.icon}`}></i>
                              </div>
                              <h4 className="font-bold text-white text-lg">{uc.title}</h4>
                          </div>
                          <p className="text-zinc-400 text-sm whitespace-normal leading-snug">«{uc.text}»</p>
                      </div>
                  ))}
              </div>
          </div>
          <style dangerouslySetInnerHTML={{__html: `
            @keyframes marquee {
                0% { transform: translateX(0); }
                100% { transform: translateX(-50%); }
            }
            .animate-marquee {
                animation: marquee 30s linear infinite;
            }
            .animate-marquee:hover {
                animation-play-state: paused;
            }
          `}} />
      </section>

      {/* PRICING SECTION */}
      <section className="py-32 px-4">
          <div className="max-w-6xl mx-auto">
             <div className="text-center mb-20">
                 <h2 className="text-4xl md:text-6xl font-bold mb-4">Тарифы</h2>
                 <p className="text-zinc-400">Прозрачная цена. Максимальная автономия.</p>
             </div>
             
             <div className="grid md:grid-cols-3 gap-8 items-center">
                 {tariffs.map((t, i) => (
                     <div key={i} className={`p-8 rounded-3xl border ${t.color} bg-black/40 backdrop-blur relative flex flex-col h-full transition-transform hover:-translate-y-2`}>
                         <h3 className="text-2xl font-bold mb-2">{t.name}</h3>
                         <div className="flex items-baseline gap-1 mb-6">
                             <span className="text-4xl font-bold">{t.price}₽</span>
                             <span className="text-zinc-500">/ мес</span>
                         </div>
                         <div className="space-y-4 mb-8 flex-1">
                             <div className="flex items-center gap-3 text-sm">
                                 <i className="fa-solid fa-layer-group text-indigo-500"></i>
                                 <span><b>{t.posts}</b> постов в месяц</span>
                             </div>
                             <div className="flex items-center gap-3 text-sm">
                                 <i className="fa-solid fa-fingerprint text-indigo-500"></i>
                                 <span>{t.brands}</span>
                             </div>
                             {t.features.map((feat, fi) => (
                                 <div key={fi} className="flex items-center gap-3 text-sm text-zinc-300">
                                     <i className="fa-solid fa-check text-zinc-600"></i>
                                     <span>{feat}</span>
                                 </div>
                             ))}
                         </div>
                         <button onClick={onEnter} className={`w-full py-3 rounded-xl font-bold text-sm transition-colors ${i === 1 ? 'bg-indigo-600 text-white hover:bg-indigo-500' : 'bg-white/10 text-white hover:bg-white/20'}`}>
                             Выбрать
                         </button>
                     </div>
                 ))}
             </div>
          </div>
      </section>

      {/* OBJECTIONS / FAQ */}
      <section className="py-32 px-4 bg-[#08080a] border-t border-white/5">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold mb-16 text-center tracking-tight">10 Сомнений, которые мы развеем</h2>
          <div className="space-y-3">
            {objections.map((item, index) => (
              <div key={index} className={`border ${activeFAQ === index ? 'border-indigo-500/50 bg-white/5' : 'border-white/5 bg-transparent'} rounded-xl overflow-hidden transition-all duration-300`}>
                <button 
                  onClick={() => toggleFAQ(index)}
                  className="w-full flex justify-between items-center p-5 text-left hover:bg-white/5 transition-colors"
                >
                  <span className={`font-medium text-lg pr-4 ${activeFAQ === index ? 'text-white' : 'text-zinc-300'}`}>{item.q}</span>
                  <span className={`flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-full border border-white/10 text-zinc-500 transform transition-transform duration-300 ${activeFAQ === index ? 'rotate-45 bg-white text-black border-transparent' : ''}`}>
                    <i className="fa-solid fa-plus"></i>
                  </span>
                </button>
                <div 
                  className={`overflow-hidden transition-all duration-500 ease-in-out ${activeFAQ === index ? 'max-h-60 opacity-100' : 'max-h-0 opacity-0'}`}
                >
                  <div className="p-5 pt-0 text-zinc-400 text-sm leading-relaxed border-t border-white/5 mt-2 pl-5">
                    {item.a}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="py-40 px-4 text-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-t from-indigo-900/30 to-transparent pointer-events-none"></div>
        <div className="relative z-10 animate-fade-in">
          <h2 className="text-5xl md:text-8xl font-bold tracking-tighter mb-8 leading-none">ГОТОВЫ<br/>ДОМИНИРОВАТЬ?</h2>
          <p className="text-zinc-400 mb-10 max-w-lg mx-auto">Присоединяйтесь к новой эре контента. Без рутины. Без переплат. Только чистое творчество.</p>
          <button onClick={onEnter} className="bg-white text-black px-12 py-5 rounded-full font-bold text-xl hover:scale-105 hover:bg-indigo-50 transition-all shadow-[0_0_60px_rgba(255,255,255,0.2)]">
            Запустить RE:CREATA
          </button>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-white/10 py-12 px-6 text-center text-zinc-600 text-xs uppercase tracking-widest bg-black">
        <div className="flex flex-col md:flex-row justify-center gap-4 md:gap-8 mb-8">
          <button onClick={() => setActiveModal('privacy')} className="hover:text-white transition-colors">Политика Конфиденциальности</button>
          <button onClick={() => setActiveModal('terms')} className="hover:text-white transition-colors">Публичная Оферта</button>
          <button onClick={() => setActiveModal('status')} className="hover:text-white transition-colors">Статус API</button>
        </div>
        <p>&copy; 2024 RE:CREATA AI Systems. Все права защищены.</p>
      </footer>
    </div>
  );
};

export default LandingPage;