import { Modal, normalizePath, Notice, Setting, stringifyYaml, type App, type TFolder } from 'obsidian';
import { COLUMNS, type Kind } from './board.ts';
import { writeHead } from './table.ts';

const note = (properties: object) => `---\n${stringifyYaml(properties)}---\n`;

/** The files of a new board: a first example to change or delete. From then on only what is in the folder counts. */
function files(folder: string, name: string): Record<string, string> {
	const inFolder = (sub: string) => `file.inFolder(${JSON.stringify(`${folder}/${sub}`)})`;
	const table = (sub: string, order: string[], more = {}) => ({ type: 'table', name: sub, filters: { and: [inFolder(sub)] }, order: ['file.name', ...order], ...more });
	const kind = (properties: Omit<Kind, 'name'>) => note(properties);
	return {
		'Types/Task.md': note({ steps: ['To do', 'Doing', 'Done'] }),
		'Kinds/Waiting for you.md': kind({ order: 1, open: true, section: 'Needs you', colour: 'amber', icon: 'question', meaning: 'Open until you answer or act.' }),
		'Kinds/Waiting for others.md': kind({ order: 2, open: true, section: 'Waiting for others', colour: 'pink', icon: 'play', meaning: 'Open until someone else acts.' }),
		'Kinds/Progress.md': kind({ order: 3, open: false, section: 'Good to know', colour: 'blue', icon: 'dot', meaning: 'A step forward.' }),
		'Events.md': writeHead(COLUMNS),
		[`${name}.base`]: stringifyYaml({
			views: [
				{ type: 'happenboard', name, filters: { and: [inFolder('Items'), 'closed.isEmpty()'] }, folder },
				{ type: 'happenboard-events', name: 'Events', filters: { and: [inFolder('Items')] }, folder },
				table('Items', ['type', 'step', 'closed']),
				table('Types', ['steps']),
				table('Kinds', ['order', 'open', 'section', 'colour', 'icon', 'meaning'], { sort: [{ property: 'order', direction: 'ASC' }] }),
			],
		}),
	};
}

/** True when done; false, with a notice, when it couldn't be. */
export async function createBoard({ vault, workspace }: App, parent: TFolder, name: string): Promise<boolean> {
	const folder = normalizePath(`${parent.path}/${name}`);
	let wrong = '';
	if (!name) wrong = 'Give it a name.';
	else if (/[\\/:*?"<>|#^[\]]|^\.|\.$/.test(name)) wrong = 'A name can\'t contain \\ / : * ? " < > | # ^ [ ] or start or end with a dot.';
	else if (await vault.adapter.exists(folder)) wrong = `"${name}" already exists here.`;
	if (wrong) {
		new Notice(wrong);
		return false;
	}
	try {
		for (const sub of ['', '/Items', '/Types', '/Kinds']) await vault.createFolder(folder + sub);
		for (const [path, text] of Object.entries(files(folder, name))) await vault.create(`${folder}/${path}`, text);
	} catch (e) {
		new Notice(`Creating the board failed: ${e instanceof Error ? e.message : String(e)}. Delete the folder "${name}" before you try again.`);
		return false;
	}
	void workspace.openLinkText(`${folder}/${name}.base`, '', 'tab');
	return true;
}

export class NewBoardModal extends Modal {
	constructor(app: App, private readonly parent: TFolder) {
		super(app);
	}

	onOpen() {
		let name = '';
		const create = async () => {
			if (await createBoard(this.app, this.parent, name.trim())) this.close();
		};
		this.setTitle('New happenboard');
		new Setting(this.contentEl).setName('Name').addText((text) => {
			text.onChange((value) => (name = value));
			text.inputEl.addEventListener('keydown', (e) => {
				if (e.key === 'Enter' && !e.isComposing) void create();
			});
		});
		new Setting(this.contentEl).addButton((button) => button.setButtonText('Create').setCta().onClick(create));
	}
}
