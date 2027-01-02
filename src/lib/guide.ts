import type { Locale } from './paraglide/runtime.js';

type Section = { title: string; points: string[] };

/** The guide in More. Names of pages and buttons must match those in `messages`. */
export const guide: Record<Locale, Section[]> = {
	it: [
		{
			title: 'Per cominciare',
			points: [
				'Compila il profilo del gatto in Altro, Profilo del gatto.',
				"In Altro, Predefiniti aggiungi i cibi, con l'ora del pasto, e le note di ogni giorno. Per lo stesso cibo a più orari, aggiungilo una volta per ogni ora. Per ogni voce scegli se in Oggi è già spuntata o da spuntare.",
				'In Cure aggiungi medicine e integratori, con orari e durata, e scegli come appaiono in Oggi.'
			]
		},
		{
			title: 'Ogni giorno, in Oggi',
			points: [
				'Ogni modifica si salva da sola. Un cerchio tratteggiato è una voce già spuntata: se non la cambi, a fine giornata risulta data.',
				'Tocca il nome di un pasto per scrivere quanto è stato dato e quanto è stato mangiato.',
				'Per pipì e cacche usa più e meno. Il trattino significa non registrato. Se non ce ne sono state, scegli Segna nessuna.',
				'Se in un giorno non registri nulla, resta non registrato, anche per le voci predefinite. Puoi correggere un giorno anche dopo.',
				"Gli episodi scelti in Predefiniti si registrano con un tocco. Tocca l'episodio nell'elenco per aggiungere intensità e note, o per toglierlo.",
				'Con le frecce in alto passi ai giorni precedenti.'
			]
		},
		{
			title: 'Cicli di cura',
			points: [
				"Con una data di fine l'app mostra a che giorno sei e quanti ne mancano. Senza fine, la cura è continuativa.",
				'Una cura da confermare la spunti tu ogni volta: se te ne dimentichi, risulta non registrata. Una cura al bisogno invece non segnala nulla quando non la dai.',
				'Se cambi dose o orari, i giorni passati restano come erano.'
			]
		},
		{
			title: 'Storico e grafici',
			points: [
				'Nello Storico un bordo tratteggiato indica un giorno in corso o incompleto. Tocca un giorno per aprirlo.',
				'Lo Storico non elenca il cibo. Per vederlo spunta Mostra il cibo mangiato: la scelta resta su questo dispositivo.',
				'Nei Grafici le fasce grigie sono giorni non registrati, che non contano mai come zero.',
				'Se un cibo importato risulta Altro, aggiungilo una volta scegliendo il tipo giusto: vale anche per i giorni passati.',
				"L'app mostra i dati e non fa diagnosi. Per ogni dubbio chiedi al veterinario."
			]
		},
		{
			title: 'Senza connessione',
			points: [
				"Funziona dall'indirizzo HTTPS, dopo aver aperto l'app una volta con la connessione.",
				"Si apre Oggi, con l'ultima settimana e i 14 giorni seguenti. Le altre pagine hanno bisogno del server.",
				"Le modifiche restano sul dispositivo e partono quando l'app è aperta e il server risponde. Su iPhone riapri l'app per inviarle.",
				"Se due persone cambiano la stessa voce, vale l'ultima arrivata. I tocchi su pipì e cacche invece si sommano."
			]
		},
		{
			title: 'Portare i dati dentro e fuori',
			points: [
				"Importa legge file Excel e CSV, mostra un'anteprima e permette di annullare. Una colonna chiamata Medicine diventa cure, con le dosi date ogni giorno.",
				'Il report PDF, in Esporta, raccoglie grafici e storico dei mesi che scegli, con le medicine giorno per giorno.',
				'Esporta prepara anche un testo per il veterinario o per un assistente AI. Contiene dati sanitari: scegli tu a chi darlo.',
				'Ogni notte il server salva una copia. Portane una altrove ogni tanto.'
			]
		}
	],
	en: [
		{
			title: 'Getting started',
			points: [
				'Fill in the profile of the cat in More, Cat profile.',
				'In More, Defaults add the foods, with the time of the meal, and the notes of every day. For the same food at several times, add it once for each time. For each item you choose whether it is already ticked in Today or to tick.',
				'In Treatments add medicines and supplements, with their times and duration, and choose how they appear in Today.'
			]
		},
		{
			title: 'Every day, in Today',
			points: [
				'Every change is saved by itself. A dashed circle is an item already ticked: if you leave it, it counts as given when the day ends.',
				'Tap the name of a meal to write how much was given and how much was eaten.',
				'For pee and poop use plus and minus. A dash means not recorded. If there were none, choose Mark none.',
				'A day on which you record nothing stays not recorded, defaults included. You can still correct a day later.',
				'The episodes chosen in Defaults are recorded with one tap. Tap an episode in the list to add its severity and notes, or to remove it.',
				'The arrows at the top lead to earlier days.'
			]
		},
		{
			title: 'Courses of treatment',
			points: [
				'With an end date the app shows which day you are on and how many are left. Without one, the treatment is long-term.',
				'A treatment to confirm is ticked by you each time: if you forget, it shows as not recorded. One given only when needed reports nothing when you do not give it.',
				'If you change the dose or the times, past days stay as they were.'
			]
		},
		{
			title: 'History and charts',
			points: [
				'In History a dashed border marks a day in progress or incomplete. Tap a day to open it.',
				'History does not list the food. To see it, tick Show the food eaten: the choice stays on this device.',
				'In Charts the grey bands are days that were not recorded. They never count as zero.',
				'If an imported food is shown as Other, add it once with the right type: it applies to past days too.',
				'The app shows data and makes no diagnosis. For any doubt ask your vet.'
			]
		},
		{
			title: 'Without a connection',
			points: [
				'It works from the HTTPS address, after you have opened the app once with a connection.',
				'Today opens, with the last week and the 14 days that follow. The other pages need the server.',
				'Changes stay on the device and leave when the app is open and the server answers. On an iPhone, open the app again to send them.',
				'If two people change the same item, the last one to arrive counts. Taps on pee and poop add up instead.'
			]
		},
		{
			title: 'Bringing data in and out',
			points: [
				'Import reads Excel and CSV files, shows a preview and can be undone. A column named Medicines becomes treatments, with the doses given on each day.',
				'The PDF report, in Export, holds charts and history of the months you choose, with the medicines of each day.',
				'Export also prepares a text for the vet or for an AI assistant. It holds health data: you choose who gets it.',
				'Every night the server saves a copy. Take one elsewhere from time to time.'
			]
		}
	]
};
