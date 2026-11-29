import TestDesktopInput from '@desktop/TestDesktopInput';
import isTestDesktop from '@src/lib/isTestDesktop';
import autoBind from 'auto-bind';

import GameView from './views/game-view/game-view';
import QRCodeView from './views/qr-code-view/qr-code-view';

class Desktop {
  private app: HTMLElement = document.querySelector('#app')!;
  private qrCodeView?: QRCodeView;

  constructor() {
    autoBind(this);

    // `?test-desktop` (local only): no phone to wait for, straight into the game.
    if (isTestDesktop()) {
      TestDesktopInput.joinLocalPlayer();
      this.onGameStart();
      return;
    }

    this.qrCodeView = new QRCodeView({ onGameStart: this.onGameStart });
    this.app.appendChild(this.qrCodeView.view);
  }

  private onGameStart() {
    this.qrCodeView?.view.remove();
    this.app.appendChild(new GameView().view);
  }
}

export default new Desktop();
