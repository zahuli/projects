import pygame
import random
import sys

CELL = 20
COLS = 30
ROWS = 30
WIDTH = COLS * CELL
HEIGHT = ROWS * CELL
FPS = 10

BLACK  = (0, 0, 0)
GREEN  = (0, 200, 0)
LIME   = (0, 255, 0)
RED    = (220, 50, 50)
GRAY   = (40, 40, 40)
DARK   = (20, 20, 20)


def snap(val):
    return (val // CELL) * CELL


class SnakeGame:
    def __init__(self):
        self.reset()

    def reset(self):
        cx = snap(WIDTH / 2)
        cy = snap(HEIGHT / 2)
        self.segments = [[cx, cy], [cx - CELL, cy], [cx - CELL * 2, cy]]
        self.dx = CELL
        self.dy = 0
        self.next_dx = CELL
        self.next_dy = 0
        self.score = 0
        self.game_over = False
        self.place_food()

    def place_food(self):
        occupied = set(map(tuple, self.segments))
        while True:
            fx = random.randint(0, COLS - 1) * CELL
            fy = random.randint(0, ROWS - 1) * CELL
            if (fx, fy) not in occupied:
                self.food = [fx, fy]
                break

    def turn(self, dx, dy):
        if dx != 0 and self.dx != 0:
            return
        if dy != 0 and self.dy != 0:
            return
        self.next_dx = dx
        self.next_dy = dy

    def step(self):
        if self.game_over:
            return

        self.dx = self.next_dx
        self.dy = self.next_dy

        head = [self.segments[0][0] + self.dx, self.segments[0][1] + self.dy]

        if head[0] < 0 or head[0] >= WIDTH or head[1] < 0 or head[1] >= HEIGHT:
            self.game_over = True
            return

        if head in self.segments:
            self.game_over = True
            return

        self.segments.insert(0, head)

        if head == self.food:
            self.score += 10
            self.place_food()
        else:
            self.segments.pop()

    def draw(self, surface):
        surface.fill(BLACK)

        # Grid
        for x in range(0, WIDTH, CELL):
            pygame.draw.line(surface, GRAY, (x, 0), (x, HEIGHT))
        for y in range(0, HEIGHT, CELL):
            pygame.draw.line(surface, GRAY, (0, y), (WIDTH, y))

        # Food
        fx, fy = self.food
        pygame.draw.ellipse(surface, RED, (fx + 3, fy + 3, CELL - 6, CELL - 6))

        # Snake
        for i, (sx, sy) in enumerate(self.segments):
            color = LIME if i == 0 else GREEN
            pygame.draw.rect(surface, color, (sx + 1, sy + 1, CELL - 2, CELL - 2), border_radius=4)

        # Game over: dim the board
        if self.game_over:
            overlay = pygame.Surface((WIDTH, HEIGHT))
            overlay.set_alpha(160)
            overlay.fill(DARK)
            surface.blit(overlay, (0, 0))
            # Draw a simple X pattern in the center to signal game over
            cx, cy = WIDTH // 2, HEIGHT // 2
            pygame.draw.line(surface, RED, (cx - 40, cy - 40), (cx + 40, cy + 40), 6)
            pygame.draw.line(surface, RED, (cx + 40, cy - 40), (cx - 40, cy + 40), 6)


def update_title(game):
    if game.game_over:
        pygame.display.set_caption(f"Snake — GAME OVER  |  Score: {game.score}  |  Press R to restart")
    else:
        pygame.display.set_caption(f"Snake — Score: {game.score}  |  WASD / Arrows  |  ESC to quit")


def main():
    pygame.init()
    screen = pygame.display.set_mode((WIDTH, HEIGHT))
    clock = pygame.time.Clock()

    game = SnakeGame()
    update_title(game)

    move_event = pygame.USEREVENT + 1
    pygame.time.set_timer(move_event, 1000 // FPS)

    while True:
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                pygame.quit()
                sys.exit()

            if event.type == pygame.KEYDOWN:
                if event.key in (pygame.K_UP, pygame.K_w):
                    game.turn(0, -CELL)
                elif event.key in (pygame.K_DOWN, pygame.K_s):
                    game.turn(0, CELL)
                elif event.key in (pygame.K_LEFT, pygame.K_a):
                    game.turn(-CELL, 0)
                elif event.key in (pygame.K_RIGHT, pygame.K_d):
                    game.turn(CELL, 0)
                elif event.key == pygame.K_r and game.game_over:
                    game.reset()
                    update_title(game)
                elif event.key == pygame.K_ESCAPE:
                    pygame.quit()
                    sys.exit()

            if event.type == move_event:
                game.step()
                update_title(game)

        game.draw(screen)
        pygame.display.flip()
        clock.tick(60)


if __name__ == "__main__":
    main()
