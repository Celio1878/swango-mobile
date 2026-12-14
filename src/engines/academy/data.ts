import type { AcademyTrack, B3AssetClassEducationRow, SecurityChecklistItem } from "./types";

export const SECURITY_AUDIT_CHECKLIST: SecurityChecklistItem[] = [
  {
    id: "sec_pix_limits",
    category: "digital_protection",
    weight: 10,
    title: {
      en: "Reduced Daytime & Nighttime Pix Limits",
      pt: "Limites Diurnos e Noturnos de Pix Reduzidos",
    },
    detail: {
      en: "Set daily Pix limits to only your normal daily expense (R$ 500–R$ 1,500). Increases require 24h–48h.",
      pt: "Ajuste o limite diário e noturno do Pix no banco para apenas o uso do dia a dia (R$ 500 a R$ 1.500).",
    },
  },
  {
    id: "sec_street_mode",
    category: "digital_protection",
    weight: 10,
    title: {
      en: "Banking App Street Mode & Biometric Lock",
      pt: "Modo Rua e Bloqueio Biométrico no Banco",
    },
    detail: {
      en: "Activate Street Mode so high transfers are blocked outside trusted home Wi-Fi.",
      pt: "Ative o Modo Rua para bloquear transferências altas fora do Wi-Fi de casa.",
    },
  },
  {
    id: "sec_2fa_app",
    category: "digital_protection",
    weight: 10,
    title: {
      en: "Authenticator App 2FA (No SMS Recovery)",
      pt: "Autenticação em 2 Fatores por App (Sem SMS)",
    },
    detail: {
      en: "Protect your email and broker with an authenticator app to prevent SIM-swap attacks.",
      pt: "Proteja e-mail e corretora com autenticador em aplicativo para evitar golpes de SIM Swap.",
    },
  },
  {
    id: "sec_virtual_cards",
    category: "digital_protection",
    weight: 10,
    title: {
      en: "Temporary Virtual Cards for Online Shopping",
      pt: "Cartão Virtual Temporário para Compras Online",
    },
    detail: {
      en: "Use virtual cards with a low limit and lock them after online purchases.",
      pt: "Use cartão virtual com limite controlado e bloqueie após compras avulsas.",
    },
  },
  {
    id: "sec_device_separation",
    category: "digital_protection",
    weight: 10,
    title: {
      en: "Investment Account Isolated from Street Phone",
      pt: "Corretora Isolada do Celular de Uso na Rua",
    },
    detail: {
      en: "Keep main investment apps on a home device or encrypted hidden folder.",
      pt: "Evite manter o app da corretora aberto no celular de rua ou use pasta segura criptografada.",
    },
  },
  {
    id: "sec_no_guaranteed_return",
    category: "anti_scam_resilience",
    weight: 10,
    title: {
      en: 'Zero Tolerance for "Guaranteed High Return"',
      pt: 'Tolerância Zero para "Retorno Garantido"',
    },
    detail: {
      en: 'Promising 2%–5% fixed monthly returns or "Pix multiplier" is always fraud.',
      pt: 'Qualquer promessa de 2% a 5% fixos ao mês ou "robô de Pix" é pirâmide ou golpe.',
    },
  },
  {
    id: "sec_cvm_broker_check",
    category: "anti_scam_resilience",
    weight: 10,
    title: {
      en: "Transfer Only to Your Own CPF at Regulated Brokers",
      pt: "Transferir Apenas para Mesma Titularidade (Seu CPF)",
    },
    detail: {
      en: "Legitimate brokers only accept deposits into your own CPF account.",
      pt: "Corretoras reais só recebem depósitos em conta no seu próprio CPF.",
    },
  },
  {
    id: "sec_whatsapp_call_verify",
    category: "anti_scam_resilience",
    weight: 10,
    title: {
      en: "Voice Verification on Urgent Pix / Bank Calls",
      pt: "Verificação por Voz Contra Falso Parente / Falso Gerente",
    },
    detail: {
      en: "Hang up and verify by calling the official number or relative directly.",
      pt: "Nunca faça Pix urgente por mensagem nem aceite ligação de falsa central.",
    },
  },
  {
    id: "sec_daily_liquidity_reserve",
    category: "anti_scam_resilience",
    weight: 10,
    title: {
      en: "Emergency Reserve 100% in Daily Liquidity",
      pt: "Reserva de Emergência 100% em Liquidez Diária",
    },
    detail: {
      en: "Keep emergency cash in Tesouro Selic or 100% CDI daily liquidity.",
      pt: "Mantenha sua reserva em Tesouro Selic ou CDB 100% CDI com resgate diário.",
    },
  },
  {
    id: "sec_zero_revolving_debt",
    category: "anti_scam_resilience",
    weight: 10,
    title: {
      en: "Full Credit Card Payment (Zero Revolving Trap)",
      pt: "Pagamento Integral da Fatura (Zero Rotativo)",
    },
    detail: {
      en: "Always pay 100% of your card invoice on time to avoid 12%–15%/mo interest.",
      pt: "Pague sempre 100% da fatura até o vencimento para fugir dos juros rotativos.",
    },
  },
];

export const B3_ASSET_CLASS_GUIDE: B3AssetClassEducationRow[] = [
  {
    assetClass: "Tesouro Selic / CDB 100% CDI",
    riskLevel: { en: "Very Low (Sovereign / FGC)", pt: "Muito Baixo (Tesouro / FGC)" },
    liquidity: { en: "Daily (D+0 / D+1)", pt: "Diária (D+0 / D+1)" },
    taxRule: {
      en: "Withheld at source (22.5% to 15% >720d)",
      pt: "Retido na fonte (22,5% até 15% >720d)",
    },
    idealGoal: {
      en: "Emergency Reserve & Short-Term Goals",
      pt: "Reserva de Emergência & Curto Prazo",
    },
  },
  {
    assetClass: "Tesouro IPCA+",
    riskLevel: { en: "Low to maturity", pt: "Baixo até o vencimento" },
    liquidity: { en: "Daily Treasury repurchase", pt: "Recompra diária pelo Tesouro" },
    taxRule: {
      en: "Withheld at source (15% >2y)",
      pt: "Retido na fonte (15% acima de 2 anos)",
    },
    idealGoal: {
      en: "Purchasing Power Above Inflation (5+ yrs)",
      pt: "Proteger Poder de Compra (5+ anos)",
    },
  },
  {
    assetClass: "FIIs (Real Estate Funds)",
    riskLevel: { en: "Moderate", pt: "Moderado" },
    liquidity: { en: "B3 D+2", pt: "B3 D+2" },
    taxRule: {
      en: "Monthly dividends exempt; 20% DARF on gain",
      pt: "Rendimentos isentos; 20% DARF no lucro",
    },
    idealGoal: { en: "Monthly Passive Cashflow", pt: "Renda Passiva Mensal Isenta" },
  },
  {
    assetClass: "Ações B3 (Stocks)",
    riskLevel: { en: "High", pt: "Alto" },
    liquidity: { en: "B3 D+2", pt: "B3 D+2" },
    taxRule: {
      en: "Exempt <= R$ 20k/mo swing; 15% above",
      pt: "Isento até R$ 20 mil/mês; 15% acima",
    },
    idealGoal: { en: "Long-Term Wealth & Dividends", pt: "Crescimento & Dividendos" },
  },
  {
    assetClass: "ETFs & BDRs",
    riskLevel: { en: "Moderate–High", pt: "Moderado–Alto" },
    liquidity: { en: "B3 D+2", pt: "B3 D+2" },
    taxRule: { en: "15% DARF on gain (no R$ 20k exemption)", pt: "15% DARF sem isenção de R$ 20k" },
    idealGoal: { en: "Broad Global Diversification", pt: "Diversificação Global" },
  },
];

export const ACADEMY_TRACKS: AcademyTrack[] = [
  {
    id: "salary_bills",
    badge: { en: "Track 1 · Paycheck & Bills", pt: "Trilha 1 · Salário & Contas" },
    title: {
      en: "Manage Salary & Monthly Bills",
      pt: "Administrar Salário e Contas do Mês",
    },
    subtitle: {
      en: "Structure fixed bills, variable caps, and Pay-Yourself-First transfers on payday.",
      pt: "Organize contas fixas, limites semanais e o hábito de se pagar primeiro.",
    },
    lessons: [
      {
        id: "sb_lesson_1",
        trackId: "salary_bills",
        durationMinutes: 4,
        title: {
          en: "1. Pay-Yourself-First & 50/30/20 Rule",
          pt: "1. Pague-se Primeiro e Divisão 50/30/20",
        },
        summary: {
          en: "Transfer your savings percentage on payday before discretionary spending begins.",
          pt: "Separe sua meta de reserva no exato dia em que o salário cai na conta.",
        },
        keyRules: [
          { en: "50% Essential Bills", pt: "50% Contas Essenciais" },
          { en: "30% Lifestyle & Variable", pt: "30% Estilo de Vida e Variáveis" },
          { en: "20% Reserve & Investing", pt: "20% Reserva e Investimentos" },
        ],
        practicalExample: {
          en: "On R$ 6,000 net: R$ 1,200 moves on Day 1 to reserve, R$ 3,000 essentials, R$ 1,800 lifestyle.",
          pt: "Em R$ 6.000 líquidos: R$ 1.200 no Dia 1 para reserva, R$ 3.000 essenciais e R$ 1.800 lazer.",
        },
      },
      {
        id: "sb_lesson_2",
        trackId: "salary_bills",
        durationMinutes: 4,
        title: {
          en: "2. Align Bill Due Dates After Payday",
          pt: "2. Sincronize Vencimentos Após o Salário",
        },
        summary: {
          en: "Set rent, utilities, and card due dates 3–5 days after salary arrives.",
          pt: "Concentre boletos e fatura do cartão 3 a 5 dias após receber o salário.",
        },
        keyRules: [
          { en: "Avoid calendar-gap overdraft fees", pt: "Elimine multas por descasamento de datas" },
          { en: "Audit recurring subscriptions quarterly", pt: "Revise assinaturas a cada 90 dias" },
        ],
        practicalExample: {
          en: "Paid on 5th working day -> align due dates to 10th–12th.",
          pt: "Recebe até o 5º dia útil -> alinhe vencimentos para o dia 10 ou 12.",
        },
      },
    ],
    quiz: [
      {
        id: "sb_q1",
        trackId: "salary_bills",
        question: {
          en: "When should you transfer money to your emergency reserve?",
          pt: "Quando você deve separar o valor da sua reserva?",
        },
        options: [
          { en: "On payday, before variable spending", pt: "No dia do pagamento, antes dos gastos variáveis" },
          { en: "Only if money remains at month end", pt: "Só se sobrar no fim do mês" },
        ],
        correctIndex: 0,
        explanation: {
          en: "Pay-Yourself-First guarantees consistent monthly savings.",
          pt: "Pagar-se primeiro garante constância na construção da reserva.",
        },
      },
    ],
  },
  {
    id: "cashflow_debt",
    badge: { en: "Track 2 · Cashflow & Credit", pt: "Trilha 2 · Controle & Cartão" },
    title: {
      en: "Installments & Escaping Debt Traps",
      pt: "Parcelamentos & Fim das Dívidas Caras",
    },
    subtitle: {
      en: "Cap stacked installments under 15% of income and compare PIX vs CDI NPV.",
      pt: "Limite parcelas a 15% da renda e compare desconto no PIX vs CDI.",
    },
    lessons: [
      {
        id: "cd_lesson_1",
        trackId: "cashflow_debt",
        durationMinutes: 4,
        title: {
          en: "1. Prevent Silent Installment Stacking",
          pt: "1. Evite o Empilhamento de Parcelas",
        },
        summary: {
          en: "Keep total monthly card installments below 15% of net income.",
          pt: "Mantenha todas as parcelas somadas abaixo de 15% da renda líquida.",
        },
        keyRules: [
          { en: "Never finance recurring consumables", pt: "Nunca parcele mercado ou combustível" },
          { en: "Kill revolving credit immediately", pt: "Zero rotativo ou cheque especial" },
        ],
        practicalExample: {
          en: "On R$ 5,000 income, cap monthly installments at R$ 750/mo.",
          pt: "Com renda de R$ 5.000, teto de R$ 750/mês em parcelas.",
        },
      },
    ],
    quiz: [
      {
        id: "cd_q1",
        trackId: "cashflow_debt",
        question: {
          en: "What is a safe ceiling for combined monthly installments?",
          pt: "Qual o teto saudável para a soma das parcelas mensais?",
        },
        options: [
          { en: "Up to 15% of net monthly income", pt: "Até 15% da renda líquida mensal" },
          { en: "Up to 60% of net monthly income", pt: "Até 60% da renda líquida mensal" },
        ],
        correctIndex: 0,
        explanation: {
          en: "Staying under 15% preserves cashflow flexibility.",
          pt: "Ficar abaixo de 15% protege sua folga financeira mensal.",
        },
      },
    ],
  },
  {
    id: "financial_security",
    badge: { en: "Track 3 · Security Shield", pt: "Trilha 3 · Segurança" },
    title: {
      en: "Emergency Reserve & Anti-Scam Shield",
      pt: "Reserva de Emergência & Anti-Golpes",
    },
    subtitle: {
      en: "Build 6–12 months of daily-liquidity protection and harden bank accounts.",
      pt: "Construa 6 a 12 meses em liquidez diária e blinde seus apps bancários.",
    },
    lessons: [
      {
        id: "fs_lesson_1",
        trackId: "financial_security",
        durationMinutes: 5,
        title: {
          en: "1. Emergency Reserve & Digital Hardening",
          pt: "1. Reserva Diária & Blindagem Digital",
        },
        summary: {
          en: "Keep 100% of your emergency fund in daily liquidity and enable Pix Street Mode.",
          pt: "Mantenha 100% da reserva em liquidez diária e ative o Modo Rua + limites de Pix.",
        },
        keyRules: [
          { en: "CLT: 6m · Autonomous: 9–12m", pt: "CLT: 6m · Autônomo: 9–12m" },
          { en: "Zero tolerance for guaranteed return scams", pt: "Zero tolerância a lucro garantido" },
        ],
        practicalExample: {
          en: "R$ 4,000 essential bills -> R$ 24,000 in Tesouro Selic / 100% CDI.",
          pt: "R$ 4.000 essenciais -> R$ 24.000 em Tesouro Selic / CDB 100% CDI.",
        },
      },
    ],
    quiz: [
      {
        id: "fs_q1",
        trackId: "financial_security",
        question: {
          en: "Where should 100% of your Emergency Reserve stay?",
          pt: "Onde deve ficar 100% da sua Reserva de Emergência?",
        },
        options: [
          { en: "Daily-liquidity Tesouro Selic or 100% CDI", pt: "Tesouro Selic ou CDB 100% CDI diário" },
          { en: "4-year locked high-volatility bonds", pt: "Títulos travados com carência de 4 anos" },
        ],
        correctIndex: 0,
        explanation: {
          en: "Emergencies require immediate redemption without drawdown risk.",
          pt: "Imprevistos exigem resgate no mesmo dia sem risco de queda.",
        },
      },
    ],
  },
  {
    id: "investing_b3",
    badge: { en: "Track 4 · Investing & B3", pt: "Trilha 4 · Investimentos & B3" },
    title: {
      en: "Real Yield, B3 Assets & DARF 6015",
      pt: "Ganho Real, B3 & DARF 6015",
    },
    subtitle: {
      en: "Beat IPCA inflation, compare Stocks/FIIs/ETFs/BDRs, and master DARF rules.",
      pt: "Supere o IPCA, entenda Ações/FIIs/ETFs/BDRs e domine o DARF.",
    },
    lessons: [
      {
        id: "ib_lesson_1",
        trackId: "investing_b3",
        durationMinutes: 5,
        title: {
          en: "1. Real Return Above IPCA & DARF 6015",
          pt: "1. Ganho Real Acima do IPCA & DARF 6015",
        },
        summary: {
          en: "Track real purchasing-power growth above IPCA and the R$ 20k swing stock exemption.",
          pt: "Foque no retorno real acima do IPCA e na isenção mensal de R$ 20 mil em ações.",
        },
        keyRules: [
          { en: "Swing Stocks <= R$ 20k/mo: Exempt", pt: "Ações Swing <= R$ 20k/mês: Isento" },
          { en: "FIIs & Day Trade: 20% DARF (no 20k limit)", pt: "FIIs & Day Trade: 20% DARF" },
        ],
        practicalExample: {
          en: "11.25% nominal vs 4.5% IPCA = ~6.46% gross real yield.",
          pt: "11,25% nominal vs 4,5% IPCA = ~6,46% de ganho real bruto.",
        },
      },
    ],
    quiz: [
      {
        id: "ib_q1",
        trackId: "investing_b3",
        question: {
          en: "Which B3 asset class has the R$ 20,000/month swing-sale tax exemption?",
          pt: "Qual classe na B3 tem isenção de IR para vendas swing até R$ 20.000/mês?",
        },
        options: [
          { en: "B3 Stocks (Ações)", pt: "Ações na B3" },
          { en: "FIIs and ETFs", pt: "FIIs e ETFs" },
        ],
        correctIndex: 0,
        explanation: {
          en: "Only individual swing-trade stock sales qualify for the R$ 20k monthly exemption.",
          pt: "Apenas vendas comuns de ações contam com a isenção de R$ 20 mil/mês.",
        },
      },
    ],
  },
];
