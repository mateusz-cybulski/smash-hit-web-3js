import DesktopNetworkManager from '@desktop/singletons/NetworkManager';
import MESSAGE_TYPES from '@src/singletons/NetworkManager/MESSAGE_TYPES';
import autoBind from 'auto-bind';

/** The one player of `?test-desktop`. */
const LOCAL_PLAYER: PlayerJoinedPayload = {
  color: '#ff6600',
  isLocal: true,
  playerId: 'test-desktop',
};

/**
 * `?test-desktop` (local development): the mouse stands in for a phone. It sends the same game
 * messages a phone would (aim on move, throw on click), straight to the local handlers, so the
 * game runs its real code paths without sockets.
 */
class TestDesktopInput {
  static joinLocalPlayer() {
    DesktopNetworkManager.instance.receive(MESSAGE_TYPES.PLAYER_JOINED, LOCAL_PLAYER);
  }

  constructor(private canvas: HTMLCanvasElement) {
    autoBind(this);

    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerdown', this.onPointerDown);
  }

  private onPointerMove(event: PointerEvent) {
    const [x, y] = this.toScreen(event);
    DesktopNetworkManager.instance.receive(MESSAGE_TYPES.AIM_UPDATE, {
      playerId: LOCAL_PLAYER.playerId,
      position: [x, y],
    });
  }

  private onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return;

    const [x, y] = this.toScreen(event);
    DesktopNetworkManager.instance.receive(MESSAGE_TYPES.BALL_THROWN, {
      direction: [x, y, 0],
      playerId: LOCAL_PLAYER.playerId,
    });
  }

  /** Pointer position as -1..1 screen coordinates (y up), like a phone's aim. */
  private toScreen(event: PointerEvent): [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    return [
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    ];
  }
}

export default TestDesktopInput;
