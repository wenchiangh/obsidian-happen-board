import { Notice, parseYaml, Plugin, stringifyYaml, TFolder } from 'obsidian';
import { BoardView } from './board-view.ts';
import { EventsView } from './events-view.ts';
import { movePaths } from './moved-folder.ts';
import { NewBoardModal } from './new-board.ts';
import { archiveOption, folderOption } from './view.ts';

export default class Happenboard extends Plugin {
	onload() {
		this.registerBasesView('happenboard', {
			name: 'Happenboard',
			icon: 'lucide-layout-list',
			factory: (controller, parent) => new BoardView(controller, parent),
			options: () => [folderOption],
		});
		this.registerBasesView('happenboard-events', {
			name: 'Happenboard events',
			icon: 'lucide-history',
			factory: (controller, parent) => new EventsView(controller, parent),
			options: () => [folderOption, archiveOption],
		});

		this.registerEvent(this.app.workspace.on('file-menu', (menu, file) => {
			if (!(file instanceof TFolder)) return;
			menu.addItem((item) => item.setTitle('New happenboard').setIcon('lucide-layout-list').onClick(() => new NewBoardModal(this.app, file).open()));
		}));

		let last = Promise.resolve(); // one at a time: a move reports every subfolder too
		this.registerEvent(this.app.vault.on('rename', (file, old) => {
			if (!(file instanceof TFolder)) return;
			last = last.then(() => this.followFolder(old, file.path));
		}));
	}

	/** A board's Base names its folder by path, so the path follows when that folder, or one above it, is moved or renamed. */
	private async followFolder(old: string, now: string) {
		const { vault } = this.app;
		for (const file of vault.getFiles().filter((f) => f.extension === 'base')) {
			try {
				if (!(await vault.read(file)).includes('happenboard')) continue;
				await vault.process(file, (text) => {
					const base = parseYaml(text) as Parameters<typeof movePaths>[0];
					return movePaths(base, old, now) ? stringifyYaml(base) : text;
				});
			} catch (e) {
				new Notice(`Happenboard couldn't correct the folder in ${file.path}: ${e instanceof Error ? e.message : String(e)}`);
			}
		}
	}
}
