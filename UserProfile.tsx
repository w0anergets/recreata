import React, { useState } from 'react';
import { TelegramConfig, UserProfile, PlanType } from '../types';

interface UserProfileProps {
    isOpen: boolean;
    onClose: () => void;
    config: TelegramConfig;
    setConfig: (cfg: TelegramConfig) => void;
    user: UserProfile;
    onUpdateSubscription: (plan: PlanType) => void;
    
    // Connection Actions
    onScanChats: () => void;
    onTestConnection: () => void;
    testStatus: 'idle' | 'testing' | 'success' | 'failed';
    isScanning: boolean;
    foundChats: Array<{id: string, title: string, type: string}>;
    scanMessage?: string;
}

const UserProfileComponent: React.FC<UserProfileProps> = ({
    isOpen, onClose, config, setConfig, user, onUpdateSubscription,
    onScanChats, onTestConnection, testStatus, isScanning, foundChats, scanMessage
}) => {
    const [activeTab, setActiveTab] = useState<'connection' | 'account' | 'tariff'>('connection');
    const [showTariffSelection, setShowTariffSelection] = useState(false);
    const [isProcessingPayment, setIsProcessingPayment] = useState(false);
    const [showHelp, setShowHelp] = useState(false);

    if (!isOpen) return null;

    const formatLimit = (limit: number) => limit >= 10000 ? '∞' : limit;
    
    // Helpers for Tariff UI
    const plans: {id: PlanType, name: string, price: string, posts: number, color: string, features: string[]}[] = [
        { id: 'start', name: "Старт", price: "3 000₽", posts: 30, color: "bg-zinc-800 border-white/10", features: ["30 Постов", "1 Бренд", "Базовая поддержка"] },
        { id: 'smart', name: "Смарт", price: "6 000₽", posts: 150, color: "bg-indigo-900/40 border-indigo-500/50 shadow-indigo-500/20", features: ["150 Постов", "1 Бренд", "Приоритетная генерация"] },
        { id: 'star', name: "Стар", price: "25 000₽", posts: 1000, color: "bg-gradient-to-br from-purple-900/40 to-pink-900/40 border-purple-500/50 shadow-purple-500/20", features: ["1000 Постов", "Мульти-бренд", "Персональный менеджер"] }
    ];

    const handleBuyPlan = (planId: PlanType) => {
        setIsProcessingPayment(true);
        // Simulate API Payment
        setTimeout(() => {
            onUpdateSubscription(planId);
            setIsProcessingPayment(false);
            setShowTariffSelection(false);
        }, 2000);
    };

    const renderConnectionTab = () => (
        <div className="space-y-6 animate-fade-in">
             <div className="flex items-center gap-2 mb-2">
                <h3 className="text-lg font-bold text-white">Настройка Telegram</h3>
                <button onClick={() => setShowHelp(!showHelp)} className="text-zinc-500 hover:text-accent-blue transition-colors ml-auto"><i className="fa-regular fa-circle-question"></i> Помощь</button>
            </div>
            
            {showHelp && (
                <div className="bg-blue-500/10 border border-blue-500/20 p-4 rounded-xl text-xs text-blue-200 space-y-2 mb-4">
                    <ol className="list-decimal list-inside space-y-1">
                        <li>Создайте бота в <a href="https://t.me/BotFather" target="_blank" className="underline font-bold">@BotFather</a>.</li>
                        <li>Скопируйте <b>API Token</b>.</li>
                        <li>Добавьте бота админом в ваш канал.</li>
                        <li>Напишите любой пост в канал.</li>
                        <li>Нажмите <b>Сканировать</b>.</li>
                    </ol>
                </div>
            )}

            <div className="space-y-4">
                <div className="space-y-1">
                    <label className="text-xs text-zinc-500 font-bold uppercase">Bot Token</label>
                    <input 
                        type="password" 
                        value={config.botToken} 
                        onChange={e => setConfig({...config, botToken: e.target.value})} 
                        className="glass-input w-full p-3 rounded-xl text-white text-sm font-mono tracking-wide" 
                        placeholder="123456:ABC-DEF..." 
                    />
                </div>
                
                <div className="space-y-1">
                    <label className="text-xs text-zinc-500 font-bold uppercase">Chat ID</label>
                    <input 
                        type="text" 
                        value={config.chatId} 
                        onChange={e => setConfig({...config, chatId: e.target.value})} 
                        className="glass-input w-full p-3 rounded-xl text-white text-sm font-mono tracking-wide" 
                        placeholder="-100..." 
                    />
                </div>

                <div className="flex gap-2 pt-2">
                    <button onClick={onScanChats} disabled={isScanning || !config.botToken} className="flex-1 bg-white/5 hover:bg-white/10 text-blue-400 py-3 rounded-xl text-sm font-bold border border-blue-500/20 transition-all disabled:opacity-50">
                        {isScanning ? <i className="fa-solid fa-circle-notch fa-spin"></i> : <i className="fa-solid fa-satellite-dish"></i>} Сканировать
                    </button>
                    <button onClick={onTestConnection} disabled={testStatus === 'testing' || !config.botToken} className={`flex-1 py-3 rounded-xl text-sm font-bold border transition-all flex items-center justify-center gap-2 ${testStatus === 'success' ? 'bg-green-500/20 text-green-400 border-green-500/30' : testStatus === 'failed' ? 'bg-red-500/20 text-red-400 border-red-500/30' : 'bg-white/5 hover:bg-white/10 text-zinc-300 border-white/5'}`}>
                        {testStatus === 'testing' && <i className="fa-solid fa-circle-notch fa-spin"></i>}
                        {testStatus === 'success' && <><i className="fa-solid fa-check"></i> Подключено</>}
                        {testStatus === 'failed' && <><i className="fa-solid fa-xmark"></i> Ошибка</>}
                        {testStatus === 'idle' && 'Проверить'}
                    </button>
                </div>

                {scanMessage && (
                    <div className="mt-3 p-2 rounded-lg bg-white/5 border border-white/10 text-xs text-zinc-400 text-center animate-fade-in">
                        {scanMessage}
                    </div>
                )}

                {foundChats.length > 0 && (
                    <div className="bg-black/40 rounded-xl border border-white/10 overflow-hidden">
                        <div className="px-3 py-2 bg-white/5 text-[10px] uppercase font-bold text-zinc-500">Найденные чаты</div>
                        <div className="max-h-32 overflow-y-auto custom-scrollbar">
                            {foundChats.map(c => (
                                <div key={c.id} onClick={() => setConfig({...config, chatId: c.id})} className="p-3 hover:bg-white/5 cursor-pointer border-b border-white/5 last:border-0 flex justify-between items-center group">
                                    <div className="flex items-center gap-2">
                                        <i className={`fa-solid ${c.type === 'channel' ? 'fa-bullhorn' : 'fa-users'} text-zinc-500 group-hover:text-white`}></i>
                                        <span className="text-sm text-zinc-300 group-hover:text-white truncate max-w-[150px]">{c.title}</span>
                                    </div>
                                    <span className="text-[10px] font-mono text-zinc-600">{c.id}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );

    const renderAccountTab = () => (
        <div className="space-y-6 animate-fade-in">
             <h3 className="text-lg font-bold text-white mb-6">Данные Аккаунта</h3>
             
             <div className="bg-white/5 border border-white/5 rounded-2xl p-6 space-y-6">
                <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-2xl font-bold text-white shadow-lg">
                        {user.email.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                        <div className="text-xs text-zinc-500 uppercase font-bold mb-1">User ID</div>
                        <div className="font-mono text-zinc-200 bg-black/40 px-2 py-1 rounded text-sm select-all">{user.id}</div>
                    </div>
                </div>
                
                <div className="h-px bg-white/5 w-full"></div>

                <div className="grid grid-cols-1 gap-4">
                    <div>
                        <label className="text-xs text-zinc-500 uppercase font-bold block mb-1">E-mail</label>
                        <div className="flex items-center justify-between bg-black/20 p-3 rounded-xl border border-white/5">
                            <span className="text-zinc-300">{user.email}</span>
                            <i className="fa-solid fa-lock text-zinc-600 text-xs"></i>
                        </div>
                    </div>
                    <div>
                        <label className="text-xs text-zinc-500 uppercase font-bold block mb-1">Телефон</label>
                        <div className="flex items-center justify-between bg-black/20 p-3 rounded-xl border border-white/5">
                            <span className="text-zinc-300">{user.phone}</span>
                            <button className="text-[10px] text-accent-blue hover:underline">Изменить</button>
                        </div>
                    </div>
                </div>
             </div>

             <div className="flex gap-2">
                 <button className="text-xs text-zinc-500 hover:text-white transition-colors">Сменить пароль</button>
                 <span className="text-zinc-700">•</span>
                 <button className="text-xs text-red-500/70 hover:text-red-500 transition-colors">Выйти из аккаунта</button>
             </div>
        </div>
    );

    const renderTariffTab = () => {
        // Mode 1: Selection Grid
        if (showTariffSelection) {
            return (
                <div className="animate-fade-in h-full flex flex-col">
                    <div className="flex items-center justify-between mb-4">
                        <button onClick={() => setShowTariffSelection(false)} className="text-zinc-400 hover:text-white flex items-center gap-2 text-sm font-bold">
                            <i className="fa-solid fa-arrow-left"></i> Назад
                        </button>
                        <h3 className="text-lg font-bold text-white">Выберите тариф</h3>
                    </div>

                    {isProcessingPayment ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4">
                            <div className="w-16 h-16 border-4 border-accent-purple border-t-transparent rounded-full animate-spin"></div>
                            <div>
                                <h4 className="text-xl font-bold text-white">Обработка платежа...</h4>
                                <p className="text-zinc-500 text-sm">Пожалуйста, не закрывайте окно.</p>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-4 overflow-y-auto pb-2">
                            {plans.map(plan => (
                                <div key={plan.id} className={`p-4 rounded-xl border ${plan.color} relative overflow-hidden group transition-transform active:scale-95`}>
                                    <div className="flex justify-between items-start relative z-10">
                                        <div>
                                            <h4 className="text-xl font-bold text-white">{plan.name}</h4>
                                            <div className="text-lg font-bold text-zinc-300 mt-1">{plan.price} <span className="text-xs font-normal text-zinc-500">/ мес</span></div>
                                        </div>
                                        <button onClick={() => handleBuyPlan(plan.id)} className="bg-white text-black px-4 py-2 rounded-lg text-sm font-bold hover:bg-zinc-200 transition-colors">
                                            Купить
                                        </button>
                                    </div>
                                    <div className="mt-4 space-y-2 relative z-10">
                                        {plan.features.map((f, i) => (
                                            <div key={i} className="flex items-center gap-2 text-xs text-zinc-300">
                                                <i className="fa-solid fa-check text-green-400"></i> {f}
                                            </div>
                                        ))}
                                    </div>
                                    {/* Decoration */}
                                    <div className="absolute -bottom-10 -right-10 w-32 h-32 bg-white/5 rounded-full blur-2xl group-hover:bg-white/10 transition-colors"></div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            );
        }

        // Mode 2: Current Status
        const percentage = Math.min(100, (user.subscription.postsUsed / user.subscription.postsLimit) * 100);
        const isDemo = user.subscription.plan === 'demo';
        
        return (
            <div className="space-y-6 animate-fade-in">
                <h3 className="text-lg font-bold text-white mb-6">Мой Тариф</h3>

                <div className={`p-6 rounded-2xl border relative overflow-hidden ${isDemo ? 'bg-zinc-900 border-white/10' : user.subscription.plan === 'star' ? 'bg-gradient-to-r from-purple-900/50 to-pink-900/50 border-purple-500/30' : 'bg-indigo-900/30 border-indigo-500/30'}`}>
                    <div className="relative z-10">
                        <div className="flex justify-between items-start mb-6">
                            <div>
                                <div className="text-xs text-zinc-400 uppercase font-bold mb-1">Текущий план</div>
                                <h2 className="text-3xl font-bold text-white capitalize">{user.subscription.plan === 'demo' ? 'DEMO' : user.subscription.plan.toUpperCase()}</h2>
                            </div>
                            <div className={`px-3 py-1 rounded-full text-xs font-bold ${isDemo ? 'bg-yellow-500/20 text-yellow-500' : 'bg-green-500/20 text-green-500'}`}>
                                Активен
                            </div>
                        </div>

                        <div className="space-y-2 mb-6">
                            <div className="flex justify-between text-sm font-medium">
                                <span className="text-zinc-300">Лимит постов</span>
                                <span className="text-white">{user.subscription.postsUsed} / {formatLimit(user.subscription.postsLimit)}</span>
                            </div>
                            <div className="h-3 w-full bg-black/40 rounded-full overflow-hidden border border-white/5">
                                <div 
                                    className={`h-full rounded-full transition-all duration-1000 ${percentage > 90 ? 'bg-red-500' : 'bg-accent-gradientStart'}`} 
                                    style={{ width: `${percentage}%` }}
                                ></div>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-zinc-500">
                             <i className="fa-regular fa-clock"></i>
                             <span>Обновление лимитов: {new Date(user.subscription.expiresAt).toLocaleDateString()}</span>
                        </div>
                    </div>
                </div>

                <button 
                    onClick={() => setShowTariffSelection(true)} 
                    className="w-full py-4 rounded-xl bg-white text-black font-bold text-lg hover:bg-zinc-200 transition-colors shadow-lg flex items-center justify-center gap-2"
                >
                    <i className="fa-solid fa-layer-group"></i> Сменить тариф
                </button>
            </div>
        );
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in" onClick={onClose}>
            <div className="bg-[#121212] border border-white/10 rounded-3xl w-full max-w-4xl h-[600px] shadow-2xl flex overflow-hidden animate-scale-in" onClick={e => e.stopPropagation()}>
                
                {/* SIDEBAR */}
                <div className="w-64 bg-black/40 border-r border-white/5 flex flex-col p-6">
                    <h2 className="text-xl font-bold text-white mb-8 tracking-tight">Настройки</h2>
                    
                    <nav className="space-y-2 flex-1">
                        <button 
                            onClick={() => setActiveTab('connection')}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${activeTab === 'connection' ? 'bg-white/10 text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-300 hover:bg-white/5'}`}
                        >
                            <i className="fa-solid fa-plug w-5 text-center"></i> Подключение
                        </button>
                        <button 
                            onClick={() => setActiveTab('account')}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${activeTab === 'account' ? 'bg-white/10 text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-300 hover:bg-white/5'}`}
                        >
                            <i className="fa-regular fa-user w-5 text-center"></i> Аккаунт
                        </button>
                        <button 
                            onClick={() => { setActiveTab('tariff'); setShowTariffSelection(false); }}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${activeTab === 'tariff' ? 'bg-white/10 text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-300 hover:bg-white/5'}`}
                        >
                            <i className="fa-solid fa-credit-card w-5 text-center"></i> Тариф
                        </button>
                    </nav>

                    <div className="pt-6 border-t border-white/5">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-zinc-700 to-zinc-600 flex items-center justify-center text-xs font-bold text-white border border-white/10">
                                {user.subscription.plan.substring(0,2).toUpperCase()}
                            </div>
                            <div>
                                <div className="text-xs text-zinc-400 font-bold uppercase">Тариф</div>
                                <div className="text-white text-sm font-bold capitalize">{user.subscription.plan}</div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* CONTENT AREA */}
                <div className="flex-1 bg-gradient-to-br from-[#121212] to-[#0a0a0a] p-8 overflow-y-auto relative">
                    <button onClick={onClose} className="absolute top-6 right-6 text-zinc-500 hover:text-white transition-colors">
                        <i className="fa-solid fa-xmark text-xl"></i>
                    </button>

                    {activeTab === 'connection' && renderConnectionTab()}
                    {activeTab === 'account' && renderAccountTab()}
                    {activeTab === 'tariff' && renderTariffTab()}
                </div>
            </div>
        </div>
    );
};

export default UserProfileComponent;