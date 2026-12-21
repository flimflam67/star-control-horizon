// Cinematic alien diplomacy comms console with typewriter effect, species voice blips,
// attitude readout, and branching narrative choices.

import { CHARACTERS, getDialogueTree } from '../data/story.js';

export class DialogueUI {
  constructor(audio, onEffect, onAction) {
    this.audio = audio;
    this.onEffect = onEffect;
    this.onAction = onAction;
    this.root = document.getElementById('view-dialogue');
    this.portraitEl = document.getElementById('dlg-portrait');
    this.nameEl = document.getElementById('dlg-name');
    this.titleEl = document.getElementById('dlg-title');
    this.attEl = document.getElementById('dlg-attitude');
    this.bodyEl = document.getElementById('dlg-body');
    this.choicesEl = document.getElementById('dlg-choices');

    this.char = null;
    this.tree = null;
    this.typingTimer = null;
    this.fullText = '';
    this.charIdx = 0;

    this.bodyEl.addEventListener('click', () => this.finishTyping());
  }

  open(characterId, state) {
    const ch = CHARACTERS[characterId];
    if (!ch) return;
    this.char = ch;
    this.state = state;
    this.tree = getDialogueTree(characterId, state);

    this.portraitEl.src = `./${ch.portrait}`;
    this.nameEl.textContent = ch.name;
    this.nameEl.style.color = ch.accent;
    this.titleEl.textContent = ch.title;

    const att = state.attitudes[ch.faction] ?? 0;
    const attText = att >= 40 ? 'ALLIED' : att >= 0 ? 'NEUTRAL / WARY' : 'HOSTILE';
    this.attEl.textContent = `SIGNAL: LOCKED · ${attText}`;
    this.attEl.style.color = att >= 40 ? '#5eb892' : att >= 0 ? '#e5a13b' : '#d94f3d';

    this.root.classList.remove('hidden');
    this.audio.setMood('diplomacy');
    this.audio.playFactionMotif(ch.faction);
    this.showNode(this.tree.start);
  }

  close() {
    if (this.typingTimer) {
      clearInterval(this.typingTimer);
      this.typingTimer = null;
    }
    this.root.classList.add('hidden');
  }

  showNode(nodeId) {
    const node = this.tree.nodes[nodeId];
    if (!node) {
      this.close();
      if (this.onAction) this.onAction({ action: 'close' });
      return;
    }

    if (this.typingTimer) clearInterval(this.typingTimer);
    this.fullText = node.text;
    this.charIdx = 0;
    this.bodyEl.textContent = '';
    this.choicesEl.innerHTML = '';

    let blipTick = 0;
    this.typingTimer = setInterval(() => {
      this.charIdx += 2;
      if (this.charIdx >= this.fullText.length) {
        this.finishTyping();
      } else {
        this.bodyEl.textContent = this.fullText.slice(0, this.charIdx);
        blipTick++;
        if (blipTick % 3 === 0) this.audio.playVoiceBlip(this.char.faction);
      }
    }, 16);

    const visibleChoices = (node.choices || []).filter((c) => !c.condition || c.condition());
    visibleChoices.forEach((choice, idx) => {
      const btn = document.createElement('button');
      btn.className = 'choice-btn';
      btn.id = `dlg-choice-${idx}`;
      btn.innerHTML = `<span class="choice-num">[${idx + 1}]</span>${choice.label}`;
      btn.addEventListener('click', () => {
        this.audio.playUI('confirm');
        if (choice.effects && this.onEffect) this.onEffect(choice.effects);
        if (choice.next) {
          this.showNode(choice.next);
        } else if (choice.action) {
          this.close();
          if (this.onAction) this.onAction(choice);
        }
      });
      this.choicesEl.appendChild(btn);
    });
  }

  finishTyping() {
    if (this.typingTimer) {
      clearInterval(this.typingTimer);
      this.typingTimer = null;
    }
    this.bodyEl.textContent = this.fullText;
  }
}
