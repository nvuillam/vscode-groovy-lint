import { DocumentsManager } from './DocumentsManager';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { URI } from 'vscode-uri';
import * as fse from "fs-extra";
import { ShowMessageRequestParams, MessageType } from 'vscode-languageserver';

const debug = require("debug")("vscode-groovy-lint");
const { glob } = require("glob");

const timeToDisplayWaitingMessageMs = 5000;

export async function lintFolder(folders: Array<any>, docManager: DocumentsManager) {

	let isLinting = true;
	let continueLinting = true;

	// Function to lint all applicable files of a folder
	async function processLintFolder() {
		const folderList = folders.map(folder => URI.from(folder).fsPath);
		debug(`Start analyzing folder(s): ${folderList.join(',')}`);
		// Browse each folder
		for (const folder of folderList) {
			// List applicable files of folder
			// The folder is sent as cwd and not in the patterns: glob reads backslashes, brackets... as special characters
			const files: string[] = await glob(['**/*.groovy', '**/Jenkins*'], { cwd: folder, absolute: true, nodir: true });
			// Trigger a lint for each of the found documents
			for (const file of files) {
				const docUri = URI.file(file).toString();
				let textDocument: TextDocument = docManager.getDocumentFromUri(docUri, false, false);
				// eslint-disable-next-line eqeqeq
				if (textDocument == null) {
					const content = await fse.readFile(file, "utf8");
					textDocument = TextDocument.create(docUri, 'groovy', 1, content.toString());
				}
				// Lint one doc after another , to do not busy too much the processor
				if (continueLinting === true) {
					await docManager.validateTextDocument(textDocument, { displayErrorsEvenIfDocumentClosed: true });
				}
			}
		}
		debug(`Completed analyzing folder(s): ${folderList.join(',')}`);
		isLinting = false;
	}

	// Request lint folders
	const lintFoldersPromise = processLintFolder();

	// Wait some seconds: if the lint is still processing, display an info message
	setTimeout(async () => {
		if (isLinting === true) {
			const msg: ShowMessageRequestParams = {
				type: MessageType.Info,
				message: `'Analyzing all files of a folder can be long, please be patient :)'`,
				actions: [
					{ title: "Ok, keep going" },
					{ title: "Cancel analysis of folder files" }
				]
			};
			const req = await docManager.connection.sendRequest('window/showMessageRequest', msg);
			if (req?.title === "Cancel lint of folders") {
				continueLinting = false;
			}
		}
	}, timeToDisplayWaitingMessageMs);

	// Await folders are linted
	await lintFoldersPromise;
}

