// Draws the furniture of a dungeon from above, with simple shapes. One tile is 1 by 1.
const drawFurniture = (() => {
  const INK = "#33261d";
  const WOOD = "#a8743f";
  const DARK_WOOD = "#7b4f2a";
  const LIGHT_WOOD = "#cb9f68";
  const STONE = "#a3a8ad";
  const DARK_STONE = "#6b7178";
  const LIGHT_STONE = "#d3d7da";
  const IRON = "#4b5158";
  const CLOTH = "#a8393c";
  const DARK_CLOTH = "#7c2529";
  const LINEN = "#f3ecdc";
  const GOLD = "#e6b73c";
  const WATER = "#4d9fd3";
  const LIGHT_WATER = "#a5d8f3";
  const FIRE = "#f28c28";
  const LIGHT_FIRE = "#ffd75e";
  const BONE = "#f2ecdb";
  const LEAF = "#5c9a4c";
  const DARK_LEAF = "#3c6e33";
  const EARTH = "#8d7050";
  const MAGIC = "#8a5cd6";
  const LIGHT_MAGIC = "#c9b2f5";

  /**
   * The shapes that a picture is made of.
   * @param {CanvasRenderingContext2D} context
   */
  const createPen = (context) => {
    const finish = (fill, outline) => {
      if (fill) {
        context.fillStyle = fill;
        context.fill();
      }
      if (outline) {
        context.strokeStyle = INK;
        context.lineWidth = outline;
        context.stroke();
      }
    };
    return {
      box: (x, y, width, height, fill, outline = 0.05, radius = 0.06) => {
        context.beginPath();
        context.roundRect(x, y, width, height, Math.min(radius, width / 2, height / 2));
        finish(fill, outline);
      },
      circle: (x, y, radius, fill, outline = 0.05) => {
        context.beginPath();
        context.arc(x, y, radius, 0, 2 * Math.PI);
        finish(fill, outline);
      },
      oval: (x, y, radiusX, radiusY, fill, outline = 0.05) => {
        context.beginPath();
        context.ellipse(x, y, radiusX, radiusY, 0, 0, 2 * Math.PI);
        finish(fill, outline);
      },
      shape: (points, fill, outline = 0.05) => {
        context.beginPath();
        points.forEach(([x, y]) => context.lineTo(x, y));
        context.closePath();
        finish(fill, outline);
      },
      line: (points, color = INK, thickness = 0.05) => {
        context.beginPath();
        points.forEach(([x, y]) => context.lineTo(x, y));
        context.strokeStyle = color;
        context.lineWidth = thickness;
        context.stroke();
      },
    };
  };

  /** Lists the middles of equal parts of a length, each about `size` long. */
  const split = (length, size = 1) => {
    const count = Math.max(1, Math.round(length / size));
    return Array.from({ length: count }, (_, i) => ((i + 0.5) * length) / count);
  };

  /** Calls a function with the middle of every tile. */
  const forTiles = (width, height, callback) =>
    split(height).forEach((y) => split(width).forEach((x) => callback(x, y)));

  /** A number between 0 and 1 that looks random, but is always the same for a place. */
  const scatter = (x, y) => (Math.abs(x * 37.7 + y * 91.3) * 7.13) % 1;

  const drawFlames = ({ circle }, x, y, size) => {
    circle(x, y, size, FIRE, 0);
    circle(x, y + size * 0.15, size * 0.6, LIGHT_FIRE, 0);
  };

  const drawPlanks = ({ box, line }, width, height, color) => {
    box(0.06, 0.08, width - 0.12, height - 0.16, color);
    if (width >= height) {
      split(height, 0.34)
        .slice(1)
        .forEach((_, i, { length }) => {
          const y = ((i + 1) * height) / (length + 1);
          line(
            [
              [0.12, y],
              [width - 0.12, y],
            ],
            DARK_WOOD,
            0.03,
          );
        });
    } else {
      split(width, 0.34)
        .slice(1)
        .forEach((_, i, { length }) => {
          const x = ((i + 1) * width) / (length + 1);
          line(
            [
              [x, 0.14],
              [x, height - 0.14],
            ],
            DARK_WOOD,
            0.03,
          );
        });
    }
  };

  const drawLiquid = ({ box, line }, width, height, color, light) => {
    box(0, 0, width, height, color, 0, 0);
    forTiles(width, height, (x, y) => {
      const shift = scatter(x, y) * 0.3 - 0.15;
      line(
        [
          [x - 0.3, y + shift],
          [x - 0.1, y + shift - 0.08],
          [x + 0.1, y + shift],
          [x + 0.3, y + shift - 0.08],
        ],
        light,
        0.05,
      );
    });
  };

  // Every picture has its front at the bottom.
  const PICTURES = {
    chair: ({ box }) => {
      box(0.24, 0.26, 0.52, 0.52, LIGHT_WOOD);
      box(0.2, 0.16, 0.6, 0.16, DARK_WOOD);
    },
    stool: ({ circle }) => {
      circle(0.5, 0.5, 0.24, LIGHT_WOOD);
      circle(0.5, 0.5, 0.1, WOOD, 0);
    },
    bench: ({ box, line }, width, height) => {
      box(0.06, 0.28, width - 0.12, height - 0.5, LIGHT_WOOD);
      line(
        [
          [0.12, 0.5 * height],
          [width - 0.12, 0.5 * height],
        ],
        WOOD,
        0.03,
      );
    },
    throne: ({ box, circle }, width, height) => {
      box(0.06, 0.06, width - 0.12, height - 0.16, GOLD);
      box(0.22, 0.3, width - 0.44, height - 0.48, CLOTH);
      circle(0.16, 0.16, 0.1, CLOTH, 0.03);
      circle(width - 0.16, 0.16, 0.1, CLOTH, 0.03);
      circle(width / 2, 0.17, 0.09, LINEN, 0.03);
    },
    table: (pen, width, height) => drawPlanks(pen, width, height, WOOD),
    desk: ({ box, line }, width) => {
      box(0.06, 0.14, width - 0.12, 0.72, WOOD);
      box(width / 2 - 0.22, 0.4, 0.44, 0.34, LINEN, 0.03);
      line(
        [
          [width / 2 - 0.12, 0.52],
          [width / 2 + 0.12, 0.52],
        ],
        INK,
        0.03,
      );
      line(
        [
          [width / 2 - 0.12, 0.62],
          [width / 2 + 0.06, 0.62],
        ],
        INK,
        0.03,
      );
    },
    counter: ({ box }, width, height) => {
      box(0, 0.12, width, height - 0.24, DARK_WOOD);
      box(0.07, 0.24, width - 0.14, height - 0.48, LIGHT_WOOD, 0.03);
    },
    workbench: ({ box, line }, width, height) => {
      box(0.05, 0.1, width - 0.1, height - 0.2, WOOD);
      split(width).forEach((x, i) => {
        if (i % 2 === 0) {
          line(
            [
              [x - 0.25, 0.65],
              [x + 0.15, 0.4],
            ],
            DARK_WOOD,
            0.08,
          );
          box(x + 0.08, 0.26, 0.2, 0.22, IRON, 0.03);
        } else {
          box(x - 0.25, 0.3, 0.45, 0.14, LIGHT_STONE, 0.03);
          box(x - 0.2, 0.56, 0.3, 0.14, LIGHT_WOOD, 0.03);
        }
      });
    },
    "alchemy table": ({ box, circle, line }, width, height) => {
      box(0.05, 0.1, width - 0.1, height - 0.2, DARK_WOOD);
      split(width, 0.5).forEach((x, i) => {
        circle(x, i % 2 === 0 ? 0.4 : 0.58, 0.14, [LEAF, MAGIC, CLOTH, WATER][i % 4], 0.03);
        line(
          [
            [x, i % 2 === 0 ? 0.3 : 0.48],
            [x, i % 2 === 0 ? 0.18 : 0.36],
          ],
          LINEN,
          0.06,
        );
      });
    },
    lectern: ({ box, line }) => {
      box(0.2, 0.26, 0.6, 0.5, DARK_WOOD);
      box(0.25, 0.3, 0.25, 0.38, LINEN, 0.03);
      box(0.5, 0.3, 0.25, 0.38, LINEN, 0.03);
      line(
        [
          [0.5, 0.3],
          [0.5, 0.68],
        ],
        INK,
        0.04,
      );
    },
    altar: ({ box, circle, line }, width, height) => {
      box(0.04, 0.1, width - 0.08, height - 0.2, LIGHT_STONE);
      box(width / 2 - 0.3, 0.1, 0.6, height - 0.2, CLOTH, 0.03, 0);
      const middle = [width / 2, height / 2];
      Array.from({ length: 4 }, (_, i) => (i * Math.PI) / 4).forEach((angle) => {
        const [dx, dy] = [Math.cos(angle) * 0.24, Math.sin(angle) * 0.24];
        line(
          [
            [middle[0] - dx, middle[1] - dy],
            [middle[0] + dx, middle[1] + dy],
          ],
          GOLD,
          0.05,
        );
      });
      circle(...middle, 0.13, GOLD, 0.03);
    },
    bed: ({ box }, width, height) => {
      box(0.08, 0.06, width - 0.16, height - 0.14, DARK_WOOD);
      box(0.15, 0.14, width - 0.3, height - 0.3, LINEN, 0.03);
      split(width).forEach((x) => box(x - 0.26, 0.2, 0.52, 0.32, "#ffffff", 0.03, 0.12));
      box(0.13, 0.68, width - 0.26, height - 0.82, width > 1 ? CLOTH : "#5f7fa8", 0.04);
    },
    "bunk bed": ({ box, line }, width, height) => {
      box(0.08, 0.06, width - 0.16, height - 0.14, WOOD);
      box(0.18, 0.18, width - 0.36, height - 0.38, "#8b9a6b", 0.03);
      box(0.24, 0.22, width - 0.48, 0.3, LINEN, 0.03, 0.1);
      [0.25, 0.5, 0.75].forEach((share) => {
        const y = height - 0.45 + share * 0.3;
        line(
          [
            [width - 0.26, y],
            [width - 0.02, y],
          ],
          INK,
          0.05,
        );
      });
    },
    bedroll: ({ box, oval }, width, height) => {
      box(0.18, 0.15, width - 0.36, height - 0.3, "#9a8a5c", 0.04, 0.15);
      oval(width / 2, 0.38, 0.22, 0.14, LINEN, 0.03);
      box(0.16, 0.68, width - 0.32, height - 0.84, "#77683f", 0.03, 0.1);
    },
    coffin: ({ shape, line }, width, height) => {
      const outline = (inset) => [
        [width * 0.3, 0.06 + inset],
        [width * 0.7, 0.06 + inset],
        [width * 0.88 - inset, height * 0.3],
        [width * 0.7 - inset * 0.5, height - 0.08 - inset],
        [width * 0.3 + inset * 0.5, height - 0.08 - inset],
        [width * 0.12 + inset, height * 0.3],
      ];
      shape(outline(0), DARK_WOOD);
      shape(outline(0.1), WOOD, 0.03);
      line(
        [
          [width / 2, height * 0.22],
          [width / 2, height * 0.7],
        ],
        LINEN,
        0.07,
      );
      line(
        [
          [width * 0.33, height * 0.36],
          [width * 0.67, height * 0.36],
        ],
        LINEN,
        0.07,
      );
    },
    sarcophagus: ({ box, circle, line }, width, height) => {
      box(0.05, 0.05, width - 0.1, height - 0.1, DARK_STONE);
      box(0.15, 0.15, width - 0.3, height - 0.3, LIGHT_STONE, 0.03);
      const middle = width / 2;
      const size = Math.min(1.4, width * 0.8);
      circle(middle, 0.2 + size * 0.28, size * 0.2, STONE, 0.04);
      box(
        middle - size * 0.24,
        0.24 + size * 0.5,
        size * 0.48,
        height - 0.5 - size * 0.5,
        STONE,
        0.04,
        0.12,
      );
      line(
        [
          [middle, 0.34 + size * 0.5],
          [middle, height - 0.4],
        ],
        DARK_STONE,
        0.06,
      );
      line(
        [
          [middle - size * 0.16, 0.5 + size * 0.5],
          [middle + size * 0.16, 0.5 + size * 0.5],
        ],
        DARK_STONE,
        0.06,
      );
    },
    grave: ({ box, oval, line }, width, height) => {
      oval(width / 2, height / 2 + 0.14, width * 0.34, height * 0.38, EARTH);
      oval(width / 2, height / 2 + 0.16, width * 0.2, height * 0.26, "#a5886a", 0);
      box(width / 2 - 0.3, 0.05, 0.6, 0.24, LIGHT_STONE, 0.05, 0.1);
      line(
        [
          [width / 2 - 0.12, 0.17],
          [width / 2 + 0.12, 0.17],
        ],
        DARK_STONE,
        0.04,
      );
    },
    urn: ({ circle }) => {
      circle(0.5, 0.5, 0.28, "#b5694a");
      circle(0.5, 0.5, 0.16, "#8d4a30", 0.03);
      circle(0.5, 0.5, 0.07, GOLD, 0);
    },
    bones: ({ circle, line }, width, height) =>
      forTiles(width, height, (x, y) => {
        const turn = scatter(x, y) > 0.5 ? 1 : -1;
        [
          [0.32, 0.2 * turn],
          [-0.1, 0.34 * turn],
        ].forEach(([dx, dy]) => {
          line(
            [
              [x - dx, y - dy],
              [x + dx, y + dy],
            ],
            INK,
            0.17,
          );
          line(
            [
              [x - dx, y - dy],
              [x + dx, y + dy],
            ],
            BONE,
            0.1,
          );
        });
        circle(x + 0.12, y - 0.16 * turn, 0.17, BONE, 0.04);
        circle(x + 0.06, y - 0.16 * turn, 0.04, INK, 0);
        circle(x + 0.18, y - 0.16 * turn, 0.04, INK, 0);
      }),
    chest: ({ box }, width, height) => {
      box(0.1, 0.18, width - 0.2, height - 0.36, DARK_WOOD);
      box(0.1, 0.18, width - 0.2, (height - 0.36) * 0.55, WOOD);
      box(0.2, 0.18, 0.1, height - 0.36, GOLD, 0.02, 0);
      box(width - 0.3, 0.18, 0.1, height - 0.36, GOLD, 0.02, 0);
      box(width / 2 - 0.1, 0.46, 0.2, 0.2, GOLD, 0.04);
    },
    gold: ({ box, circle }, width, height) => {
      box(0.04, 0.04, width - 0.08, height - 0.08, "#b9871f", 0, 0.3);
      const colors = [CLOTH, WATER, LEAF];
      split(height, 0.25).forEach((y) =>
        split(width, 0.25).forEach((x) => {
          const shift = scatter(x, y);
          const color = shift > 0.1 ? GOLD : colors[Math.floor(shift * 30)];
          circle(x + shift * 0.08 - 0.04, y + 0.04 - shift * 0.08, 0.12, color, 0.03);
        }),
      );
    },
    barrel: ({ circle, line }) => {
      circle(0.5, 0.5, 0.34, DARK_WOOD);
      circle(0.5, 0.5, 0.25, WOOD, 0.03);
      line(
        [
          [0.3, 0.42],
          [0.7, 0.42],
        ],
        DARK_WOOD,
        0.03,
      );
      line(
        [
          [0.3, 0.58],
          [0.7, 0.58],
        ],
        DARK_WOOD,
        0.03,
      );
    },
    crate: ({ box, line }) => {
      box(0.12, 0.12, 0.76, 0.76, LIGHT_WOOD);
      box(0.22, 0.22, 0.56, 0.56, WOOD, 0.03, 0);
      line(
        [
          [0.22, 0.22],
          [0.78, 0.78],
        ],
        LIGHT_WOOD,
        0.1,
      );
    },
    sack: ({ oval, line, circle }) => {
      oval(0.5, 0.55, 0.32, 0.29, "#cdb583");
      circle(0.5, 0.36, 0.1, "#b0965f", 0.03);
      line(
        [
          [0.38, 0.6],
          [0.5, 0.5],
          [0.62, 0.62],
        ],
        "#a18a57",
        0.04,
      );
    },
    bookcase: ({ box }, width) => {
      box(0.03, 0.06, width - 0.06, 0.7, DARK_WOOD);
      const books = [CLOTH, "#3f6f9f", LEAF, GOLD, MAGIC, "#c77b3b"];
      split(width - 0.2, 0.17).forEach((x, i) => {
        box(
          0.1 + x - 0.07,
          0.3,
          0.14,
          0.4 - (i % 3) * 0.05,
          books[(i * 7) % books.length],
          0.02,
          0,
        );
      });
    },
    shelf: ({ box, circle }, width) => {
      box(0.03, 0.08, width - 0.06, 0.66, LIGHT_WOOD);
      split(width - 0.16, 0.36).forEach((x, i) => {
        if (i % 3 === 1) {
          box(0.08 + x - 0.12, 0.28, 0.24, 0.3, "#d8c9a5", 0.03);
        } else {
          circle(0.08 + x, 0.42, 0.13, i % 3 === 0 ? "#b5694a" : "#7d93a6", 0.03);
        }
      });
    },
    cabinet: ({ box, circle, line }, width) => {
      box(0.06, 0.08, width - 0.12, 0.74, DARK_WOOD);
      box(0.12, 0.14, width - 0.24, 0.46, WOOD, 0.03);
      line(
        [
          [width / 2, 0.6],
          [width / 2, 0.82],
        ],
        INK,
        0.05,
      );
      circle(width / 2 - 0.1, 0.72, 0.05, GOLD, 0);
      circle(width / 2 + 0.1, 0.72, 0.05, GOLD, 0);
    },
    "weapon rack": ({ box, line, shape }, width) => {
      box(0.05, 0.1, width - 0.1, 0.24, DARK_WOOD);
      split(width - 0.1, 0.32).forEach((x, i) => {
        const middle = 0.05 + x;
        line(
          [
            [middle, 0.16],
            [middle, 0.86],
          ],
          i % 2 === 0 ? LIGHT_WOOD : LIGHT_STONE,
          0.08,
        );
        if (i % 2 === 0) {
          shape(
            [
              [middle - 0.09, 0.68],
              [middle + 0.09, 0.68],
              [middle, 0.94],
            ],
            LIGHT_STONE,
            0.03,
          );
        } else {
          line(
            [
              [middle - 0.1, 0.38],
              [middle + 0.1, 0.38],
            ],
            GOLD,
            0.07,
          );
        }
      });
    },
    armor: ({ box, circle, shape, line }) => {
      box(0.14, 0.14, 0.72, 0.72, DARK_WOOD, 0.04);
      shape(
        [
          [0.2, 0.52],
          [0.36, 0.42],
          [0.64, 0.42],
          [0.8, 0.52],
          [0.7, 0.66],
          [0.66, 0.84],
          [0.34, 0.84],
          [0.3, 0.66],
        ],
        LIGHT_STONE,
        0.04,
      );
      circle(0.5, 0.32, 0.15, LIGHT_STONE, 0.04);
      line(
        [
          [0.4, 0.33],
          [0.6, 0.33],
        ],
        INK,
        0.06,
      );
      line(
        [
          [0.5, 0.48],
          [0.5, 0.8],
        ],
        CLOTH,
        0.08,
      );
    },
    mirror: ({ box, line }, width) => {
      box(0.06, 0.1, width - 0.12, 0.5, GOLD);
      box(0.15, 0.19, width - 0.3, 0.32, "#cfeaf5", 0.03, 0.03);
      split(width - 0.3, 0.7).forEach((x) =>
        line(
          [
            [0.15 + x - 0.14, 0.46],
            [0.15 + x + 0.08, 0.24],
          ],
          "#ffffff",
          0.07,
        ),
      );
    },
    fireplace: (pen, width) => {
      pen.box(0.02, 0.02, width - 0.04, 0.78, DARK_STONE, 0.05, 0);
      pen.box(0.16, 0.2, width - 0.32, 0.6, "#2b1b14", 0.03, 0);
      split(width - 0.36, 0.5).forEach((x) => drawFlames(pen, 0.18 + x, 0.5, 0.2));
    },
    oven: (pen, width, height) => {
      pen.box(0.05, 0.05, width - 0.1, height - 0.16, "#b9805f");
      pen.oval(width / 2, height / 2 - 0.05, width * 0.3, height * 0.28, "#9a6547", 0.04);
      pen.box(width / 2 - 0.22, height - 0.34, 0.44, 0.24, "#2b1b14", 0.04);
      drawFlames(pen, width / 2, height - 0.2, 0.09);
    },
    cauldron: ({ circle }, width) => {
      const size = width / 2;
      circle(size, size, size * 0.8, IRON);
      circle(size, size, size * 0.6, "#7fae4e", 0.04);
      circle(size * 0.85, size * 0.85, size * 0.13, "#b9dc8c", 0);
      circle(size * 1.2, size * 1.1, size * 0.1, "#b9dc8c", 0);
    },
    campfire: (pen, width) => {
      const middle = width / 2;
      const count = width > 1 ? 12 : 8;
      Array.from({ length: count }, (_, i) => (i * 2 * Math.PI) / count).forEach((angle) =>
        pen.circle(
          middle + Math.cos(angle) * middle * 0.76,
          middle + Math.sin(angle) * middle * 0.76,
          0.12,
          STONE,
          0.03,
        ),
      );
      pen.line(
        [
          [middle * 0.55, middle * 0.6],
          [middle * 1.45, middle * 1.4],
        ],
        DARK_WOOD,
        0.14,
      );
      pen.line(
        [
          [middle * 1.45, middle * 0.6],
          [middle * 0.55, middle * 1.4],
        ],
        DARK_WOOD,
        0.14,
      );
      drawFlames(pen, middle, middle, middle * 0.42);
    },
    forge: (pen, width, height) => {
      pen.box(0.03, 0.03, width - 0.06, height - 0.1, DARK_STONE);
      pen.box(0.2, 0.2, width - 0.4, height - 0.44, "#3a211a", 0.04);
      forTiles(width - 0.4, height - 0.44, (x, y) => {
        pen.circle(0.2 + x, 0.2 + y, 0.17, "#c9451d", 0);
        pen.circle(0.2 + x, 0.2 + y, 0.08, LIGHT_FIRE, 0);
      });
      split(width, 0.5).forEach((x) =>
        pen.line(
          [
            [x, height - 0.2],
            [x, height - 0.08],
          ],
          INK,
          0.03,
        ),
      );
    },
    anvil: ({ box, shape }) => {
      box(0.3, 0.36, 0.4, 0.34, DARK_WOOD);
      shape(
        [
          [0.12, 0.42],
          [0.3, 0.34],
          [0.86, 0.34],
          [0.86, 0.62],
          [0.3, 0.62],
        ],
        IRON,
      );
      box(0.4, 0.4, 0.36, 0.12, STONE, 0);
    },
    millstone: ({ circle, line }, width) => {
      const middle = width / 2;
      circle(middle, middle, middle * 0.9, DARK_STONE);
      circle(middle, middle, middle * 0.72, LIGHT_STONE, 0.04);
      Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).forEach((angle) =>
        line(
          [0.25, 0.65].map((share) => [
            middle + Math.cos(angle) * middle * share,
            middle + Math.sin(angle) * middle * share,
          ]),
          DARK_STONE,
          0.04,
        ),
      );
      circle(middle, middle, middle * 0.16, DARK_WOOD, 0.04);
    },
    machine: ({ box, circle }, width, height) => {
      box(0.06, 0.06, width - 0.12, height - 0.12, WOOD);
      const size = Math.min(width, height) * 0.3;
      const places = width > height ? split(width, height) : [width / 2];
      const lines = height > width ? split(height, width) : [height / 2];
      lines.forEach((y) =>
        places.forEach((x) => {
          Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).forEach((angle) =>
            circle(x + Math.cos(angle) * size, y + Math.sin(angle) * size, size * 0.2, IRON, 0),
          );
          circle(x, y, size, IRON, 0);
          circle(x, y, size * 0.6, STONE, 0.03);
          circle(x, y, size * 0.2, INK, 0);
        }),
      );
    },
    statue: ({ box, circle, shape }, width, height) => {
      box(0.05, 0.05, width - 0.1, height - 0.1, DARK_STONE);
      const size = Math.min(width, height);
      const place = (x, y) => [width / 2 + (x - 0.5) * size, height / 2 + (y - 0.5) * size];
      const robe = [
        [0.5, 0.36],
        [0.68, 0.44],
        [0.7, 0.6],
        [0.64, 0.6],
        [0.7, 0.86],
        [0.3, 0.86],
        [0.36, 0.6],
        [0.3, 0.6],
        [0.32, 0.44],
      ];
      shape(
        robe.map(([x, y]) => place(x, y)),
        LIGHT_STONE,
        0.04,
      );
      circle(...place(0.5, 0.29), size * 0.14, LIGHT_STONE, 0.04);
    },
    organ: ({ box, circle }, width, height) => {
      box(0.04, 0.04, width - 0.08, height - 0.12, DARK_WOOD);
      split(width - 0.2, 0.26).forEach((x) => circle(0.1 + x, 0.28, 0.1, GOLD, 0.03));
      box(width / 2 - 0.5, height - 0.5, 1, 0.3, LINEN, 0.04, 0);
      split(1, 0.125).forEach((x) =>
        box(width / 2 - 0.5 + x - 0.025, height - 0.5, 0.05, 0.16, INK, 0, 0),
      );
    },
    crystal: ({ shape, line, circle }, width) => {
      const s = width;
      circle(s / 2, s / 2, s * 0.42, "rgba(120, 220, 240, 0.35)", 0);
      shape(
        [
          [s * 0.5, s * 0.08],
          [s * 0.72, s * 0.34],
          [s * 0.62, s * 0.9],
          [s * 0.38, s * 0.9],
          [s * 0.28, s * 0.34],
        ],
        "#62cfe6",
      );
      shape(
        [
          [s * 0.2, s * 0.5],
          [s * 0.34, s * 0.66],
          [s * 0.3, s * 0.9],
          [s * 0.14, s * 0.86],
        ],
        "#3fa9c6",
        0.04,
      );
      shape(
        [
          [s * 0.8, s * 0.5],
          [s * 0.66, s * 0.66],
          [s * 0.7, s * 0.9],
          [s * 0.86, s * 0.86],
        ],
        "#3fa9c6",
        0.04,
      );
      line(
        [
          [s * 0.5, s * 0.14],
          [s * 0.45, s * 0.4],
          [s * 0.48, s * 0.84],
        ],
        "#d8f6fb",
        0.05,
      );
    },
    telescope: ({ circle, line }, width) => {
      const s = width;
      circle(s / 2, s / 2, s * 0.4, DARK_WOOD);
      circle(s / 2, s / 2, s * 0.3, WOOD, 0.03);
      line(
        [
          [s * 0.5, s * 0.12],
          [s * 0.5, s * 0.86],
        ],
        INK,
        s * 0.26,
      );
      line(
        [
          [s * 0.5, s * 0.14],
          [s * 0.5, s * 0.5],
        ],
        "#c98f3a",
        s * 0.14,
      );
      line(
        [
          [s * 0.5, s * 0.46],
          [s * 0.5, s * 0.84],
        ],
        GOLD,
        s * 0.2,
      );
      circle(s / 2, s * 0.84, s * 0.1, LIGHT_WATER, 0.04);
    },
    portal: ({ box, oval }, width, height) => {
      box(0.02, 0.1, width - 0.04, height - 0.2, DARK_STONE);
      box(0.2, 0.22, width - 0.4, height - 0.44, MAGIC, 0.03, 0.2);
      oval(width / 2, height / 2, Math.max(0.1, width / 2 - 0.35), 0.14, LIGHT_MAGIC, 0);
    },
    fountain: ({ circle }, width) => {
      const middle = width / 2;
      circle(middle, middle, middle * 0.92, LIGHT_STONE);
      circle(middle, middle, middle * 0.74, WATER, 0.04);
      circle(middle, middle, middle * 0.48, LIGHT_WATER, 0);
      circle(middle, middle, middle * 0.4, WATER, 0);
      circle(middle, middle, middle * 0.24, LIGHT_STONE, 0.04);
      circle(middle, middle, middle * 0.1, LIGHT_WATER, 0);
    },
    well: ({ circle, box }, width) => {
      const middle = width / 2;
      circle(middle, middle, middle * 0.86, STONE);
      circle(middle, middle, middle * 0.56, "#1f3a4d", 0.04);
      circle(middle * 0.9, middle * 0.9, middle * 0.2, WATER, 0);
      box(0.02, middle - 0.06, width - 0.04, 0.12, DARK_WOOD, 0.03);
    },
    pool: (pen, width, height) => drawLiquid(pen, width, height, WATER, LIGHT_WATER),
    bathtub: ({ box, circle }, width, height) => {
      box(0.1, 0.1, width - 0.2, height - 0.2, LIGHT_WOOD, 0.05, 0.3);
      box(0.2, 0.2, width - 0.4, height - 0.4, LIGHT_WATER, 0.03, 0.24);
      circle(width * 0.4, height * 0.4, 0.12, "#ffffff", 0);
      circle(width * 0.56, height * 0.5, 0.1, "#ffffff", 0);
      circle(width * 0.44, height * 0.58, 0.08, "#ffffff", 0);
    },
    privy: ({ box, circle }) => {
      box(0.08, 0.08, 0.84, 0.7, WOOD);
      circle(0.5, 0.44, 0.22, LIGHT_WOOD, 0.03);
      circle(0.5, 0.44, 0.14, INK, 0);
    },
    trough: ({ box }, width, height) => {
      box(0.06, 0.2, width - 0.12, height - 0.4, DARK_WOOD);
      box(0.16, 0.3, width - 0.32, height - 0.6, WATER, 0.03);
    },
    boat: ({ shape, line, box }, width, height) => {
      const hull = (inset) => [
        [width * 0.24 + inset, 0.06 + inset],
        [width * 0.76 - inset, 0.06 + inset],
        [width * 0.94 - inset, height * 0.35],
        [width * 0.86 - inset, height * 0.7],
        [width * 0.5, height - 0.04 - inset * 1.6],
        [width * 0.14 + inset, height * 0.7],
        [width * 0.06 + inset, height * 0.35],
      ];
      shape(hull(0), DARK_WOOD);
      shape(hull(0.11), LIGHT_WOOD, 0.03);
      split(height * 0.6, 0.8).forEach((y) =>
        box(width * 0.15, height * 0.14 + y, width * 0.7, 0.16, WOOD, 0.03, 0),
      );
      line(
        [
          [width / 2, 0.2],
          [width / 2, height - 0.3],
        ],
        WOOD,
        0.04,
      );
    },
    mushroom: ({ circle }, width, height) =>
      forTiles(width, height, (x, y) => {
        [
          [-0.12, -0.1, 0.28],
          [0.24, 0.18, 0.18],
          [-0.22, 0.28, 0.14],
        ].forEach(([dx, dy, size]) => {
          circle(x + dx, y + dy, size, "#c0455a", 0.04);
          circle(x + dx - size * 0.3, y + dy - size * 0.2, size * 0.2, LINEN, 0);
          circle(x + dx + size * 0.35, y + dy + size * 0.1, size * 0.16, LINEN, 0);
        });
      }),
    plant: ({ circle, oval }, width, height) => {
      const size = Math.min(width, height);
      circle(width / 2, height / 2, size * 0.44, DARK_LEAF);
      [
        [0, -0.2],
        [0.19, -0.02],
        [0.1, 0.18],
        [-0.12, 0.17],
        [-0.2, -0.04],
      ].forEach(([dx, dy]) =>
        circle(width / 2 + dx * size, height / 2 + dy * size, size * 0.15, LEAF, 0),
      );
      oval(width / 2, height / 2, size * 0.08, size * 0.08, "#86bd70", 0);
    },
    log: ({ box, circle, line }, width, height) => {
      line(
        [
          [width * 0.5, height * 0.3],
          [width * 0.06, height * 0.3 - 0.22],
        ],
        INK,
        0.16,
      );
      line(
        [
          [width * 0.5, height * 0.3],
          [width * 0.08, height * 0.3 - 0.2],
        ],
        DARK_WOOD,
        0.1,
      );
      line(
        [
          [width * 0.5, height * 0.55],
          [width * 0.95, height * 0.55 - 0.2],
        ],
        INK,
        0.16,
      );
      line(
        [
          [width * 0.5, height * 0.55],
          [width * 0.93, height * 0.55 - 0.18],
        ],
        DARK_WOOD,
        0.1,
      );
      box(width * 0.2, 0.03, width * 0.6, height - 0.06, DARK_WOOD, 0.05, 0.14);
      [0.36, 0.52, 0.66].forEach((share, i) =>
        line(
          [
            [width * share, 0.14 + i * 0.08],
            [width * share, height - 0.4 + i * 0.05],
          ],
          WOOD,
          0.05,
        ),
      );
      circle(width * 0.5, height - width * 0.24, width * 0.24, LIGHT_WOOD, 0.04);
      circle(width * 0.5, height - width * 0.24, width * 0.13, WOOD, 0);
    },
    nest: ({ oval, circle }, width, height) => {
      oval(width / 2, height / 2, width * 0.46, height * 0.46, "#9b7b45");
      oval(width / 2, height / 2, width * 0.37, height * 0.37, "#c0a064", 0.04);
      oval(width / 2, height / 2, width * 0.28, height * 0.28, "#7d6235", 0);
      [
        [-0.1, 0.02],
        [0.1, -0.04],
        [0.02, 0.12],
      ].forEach(([dx, dy]) =>
        circle(width * (0.5 + dx), height * (0.5 + dy), Math.min(width, height) * 0.1, LINEN, 0.03),
      );
    },
    rubble: ({ shape }, width, height) =>
      forTiles(width, height, (x, y) => {
        const shift = scatter(x, y) * 0.12;
        const stone = (dx, dy, size, color) =>
          shape(
            [
              [-1, -0.2],
              [-0.3, -0.9],
              [0.7, -0.7],
              [1, 0.2],
              [0.3, 0.9],
              [-0.7, 0.7],
            ].map(([px, py]) => [x + dx + px * size, y + dy + py * size]),
            color,
            0.04,
          );
        stone(-0.1 + shift, -0.1, 0.3, STONE);
        stone(0.24, 0.24 - shift, 0.19, DARK_STONE);
        stone(-0.27, 0.28, 0.14, LIGHT_STONE);
      }),
    ore: ({ box, shape }, width, height) => {
      box(0, 0, width, height, "#5d5449", 0, 0);
      forTiles(width, height, (x, y) => {
        const shift = scatter(x, y) * 0.3 - 0.15;
        const lump = (dx, dy, size, color) =>
          shape(
            [
              [-1, 0],
              [-0.2, -0.9],
              [0.9, -0.4],
              [0.7, 0.7],
              [-0.4, 0.8],
            ].map(([px, py]) => [x + dx + px * size, y + dy + py * size]),
            color,
            0.03,
          );
        lump(-0.2, -0.2 + shift, 0.22, "#c8d2da");
        lump(0.24 - shift, 0.1, 0.17, GOLD);
        lump(-0.14 + shift, 0.3, 0.12, "#e4eaee");
      });
    },
    hay: ({ box, line }, width, height) => {
      box(0.05, 0.05, width - 0.1, height - 0.1, "#dcbb55", 0.04, 0.2);
      forTiles(width * 2, height * 2, (x, y) => {
        const turn = scatter(x, y) - 0.5;
        line(
          [
            [x / 2 - 0.14, y / 2 - turn * 0.3],
            [x / 2 + 0.14, y / 2 + turn * 0.3],
          ],
          "#a5832c",
          0.04,
        );
      });
    },
    stalagmite: ({ shape, circle }, width) => {
      const s = width;
      circle(s * 0.5, s * 0.52, s * 0.42, EARTH);
      shape(
        [
          [s * 0.2, s * 0.64],
          [s * 0.5, s * 0.14],
          [s * 0.78, s * 0.66],
          [s * 0.5, s * 0.8],
        ],
        "#b79a78",
        0.04,
      );
      shape(
        [
          [s * 0.5, s * 0.14],
          [s * 0.78, s * 0.66],
          [s * 0.5, s * 0.8],
        ],
        "#9a7e5e",
        0,
      );
    },
    web: ({ line }, width, height) => {
      const x = width / 2;
      const y = height / 2;
      const spokes = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4 + 0.2);
      const reach = (angle, share) => [
        x + Math.cos(angle) * x * share,
        y + Math.sin(angle) * y * share,
      ];
      [
        ["#5a5560", 0.09],
        ["#ffffff", 0.045],
      ].forEach(([color, thickness]) => {
        spokes.forEach((angle) => line([[x, y], reach(angle, 0.96)], color, thickness));
        [0.35, 0.62, 0.88].forEach((share) =>
          line(
            [...spokes, spokes[0]].map((angle) => reach(angle, share)),
            color,
            thickness,
          ),
        );
      });
    },
    lava: (pen, width, height) => drawLiquid(pen, width, height, "#d9481c", "#ffb13b"),
    pit: ({ box, circle }, width, height) => {
      box(0, 0, width, height, "#17110c", 0, 0);
      forTiles(width, height, (x, y) => {
        const shift = scatter(x, y) * 0.5 - 0.25;
        circle(x + shift, y - shift * 0.7, 0.06, "#4a3c2e", 0);
        circle(x - 0.28, y + shift, 0.04, "#3a2f24", 0);
      });
    },
    ballista: ({ box, line, shape }, width, height) => {
      box(width * 0.38, height * 0.1, width * 0.24, height * 0.68, WOOD);
      line(
        [
          [width * 0.06, height * 0.42],
          [width * 0.3, height * 0.6],
          [width * 0.7, height * 0.6],
          [width * 0.94, height * 0.42],
        ],
        DARK_WOOD,
        0.14,
      );
      line(
        [
          [width * 0.06, height * 0.42],
          [width * 0.5, height * 0.2],
          [width * 0.94, height * 0.42],
        ],
        LINEN,
        0.04,
      );
      line(
        [
          [width / 2, height * 0.2],
          [width / 2, height * 0.84],
        ],
        IRON,
        0.08,
      );
      shape(
        [
          [width * 0.42, height * 0.82],
          [width * 0.58, height * 0.82],
          [width / 2, height * 0.97],
        ],
        LIGHT_STONE,
        0.03,
      );
    },
    barricade: ({ line, box }, width) => {
      box(0.03, 0.42, width - 0.06, 0.18, WOOD);
      split(width, 0.5).forEach((x) => {
        line(
          [
            [x - 0.16, 0.2],
            [x + 0.16, 0.86],
          ],
          INK,
          0.16,
        );
        line(
          [
            [x - 0.15, 0.22],
            [x + 0.15, 0.84],
          ],
          LIGHT_WOOD,
          0.09,
        );
      });
    },
    "training dummy": ({ circle, line }) => {
      line(
        [
          [0.12, 0.5],
          [0.88, 0.5],
        ],
        INK,
        0.16,
      );
      line(
        [
          [0.14, 0.5],
          [0.86, 0.5],
        ],
        LIGHT_WOOD,
        0.1,
      );
      circle(0.5, 0.5, 0.26, "#dcbb55");
      circle(0.5, 0.5, 0.15, CLOTH, 0.03);
      circle(0.5, 0.5, 0.06, LINEN, 0);
    },
    cage: ({ box, line }, width, height) => {
      box(0.06, 0.06, width - 0.12, height - 0.12, "rgba(60, 60, 66, 0.35)", 0.1);
      split(width - 0.12, 0.25).forEach((x) =>
        line(
          [
            [0.06 + x, 0.06],
            [0.06 + x, height - 0.06],
          ],
          IRON,
          0.06,
        ),
      );
      split(height - 0.12, 1).forEach((y) =>
        line(
          [
            [0.06, 0.06 + y],
            [width - 0.06, 0.06 + y],
          ],
          IRON,
          0.06,
        ),
      );
    },
    "torture rack": ({ box, circle, line }, width, height) => {
      box(0.16, 0.14, width - 0.32, height - 0.28, WOOD);
      box(0.28, 0.4, width - 0.56, height - 0.8, LIGHT_WOOD, 0.03);
      [0.26, height - 0.26].forEach((y) => {
        line(
          [
            [0.06, y],
            [width - 0.06, y],
          ],
          DARK_WOOD,
          0.14,
        );
        circle(0.1, y, 0.08, IRON, 0.02);
        circle(width - 0.1, y, 0.08, IRON, 0.02);
      });
      line(
        [
          [width * 0.36, 0.3],
          [width * 0.36, height - 0.3],
        ],
        IRON,
        0.04,
      );
      line(
        [
          [width * 0.64, 0.3],
          [width * 0.64, height - 0.3],
        ],
        IRON,
        0.04,
      );
    },
    cart: ({ box, circle, line }, width, height) => {
      [height * 0.25, height * 0.72].forEach((y) => {
        box(0.02, y - 0.16, 0.14, 0.32, IRON, 0.03);
        box(width - 0.16, y - 0.16, 0.14, 0.32, IRON, 0.03);
      });
      box(0.14, 0.1, width - 0.28, height - 0.26, WOOD);
      box(0.22, 0.18, width - 0.44, height - 0.42, DARK_WOOD, 0.03);
      forTiles(width - 0.44, height - 0.42, (x, y) =>
        circle(0.22 + x, 0.18 + y, 0.16, STONE, 0.03),
      );
      line(
        [
          [width / 2, height - 0.16],
          [width / 2, height],
        ],
        INK,
        0.07,
      );
    },
    stairs: ({ box }, width, height) => {
      const steps = split(height, 0.33);
      steps.forEach((y, i) => {
        const size = height / steps.length;
        const light = 120 + Math.round((110 * i) / steps.length);
        box(
          0.02,
          y - size / 2,
          width - 0.04,
          size,
          `rgb(${light}, ${light}, ${light + 4})`,
          0.04,
          0,
        );
      });
    },
    hatch: ({ box, line, circle }, width, height) => {
      box(0.1, 0.1, width - 0.2, height - 0.2, "#1d1713");
      line(
        [
          [width * 0.34, 0.14],
          [width * 0.34, height - 0.14],
        ],
        LIGHT_WOOD,
        0.07,
      );
      line(
        [
          [width * 0.66, 0.14],
          [width * 0.66, height - 0.14],
        ],
        LIGHT_WOOD,
        0.07,
      );
      split(height - 0.3, 0.22).forEach((y) =>
        line(
          [
            [width * 0.34, 0.15 + y],
            [width * 0.66, 0.15 + y],
          ],
          LIGHT_WOOD,
          0.06,
        ),
      );
      circle(width / 2, height - 0.16, 0.04, GOLD, 0);
    },
    rug: ({ box }, width, height) => {
      box(0.06, 0.06, width - 0.12, height - 0.12, CLOTH, 0.03, 0);
      box(0.16, 0.16, width - 0.32, height - 0.32, GOLD, 0, 0);
      box(0.21, 0.21, width - 0.42, height - 0.42, DARK_CLOTH, 0, 0);
    },
    dais: ({ box }, width, height) => {
      box(0.02, 0.02, width - 0.04, height - 0.04, "#8f8796", 0.05, 0);
      box(0.18, 0.02, width - 0.36, height - 0.2, "#b7afbf", 0.03, 0);
    },
    bridge: ({ box }, width, height) => {
      const planks = split(height, 0.34);
      const size = height / planks.length;
      planks.forEach((y, i) =>
        box(0.04, y - size / 2, width - 0.08, size, i % 2 === 0 ? WOOD : "#b5824c", 0.03, 0),
      );
      [0.02, width - 0.14].forEach((x) => box(x, 0, 0.12, height, DARK_WOOD, 0.04, 0));
    },
    rails: ({ box, line }, width) => {
      // Seen from the front, rails run from left to right.
      split(width, 0.33).forEach((x) => box(x - 0.06, 0.16, 0.12, 0.68, DARK_WOOD, 0, 0));
      [0.3, 0.7].forEach((y) =>
        line(
          [
            [0, y],
            [width, y],
          ],
          IRON,
          0.08,
        ),
      );
    },
    "magic circle": ({ circle, line }, width, height) => {
      const middle = [width / 2, height / 2];
      const size = Math.min(width, height) / 2;
      circle(...middle, size * 0.94, "rgba(138, 92, 214, 0.25)", 0);
      const points = Array.from({ length: 5 }, (_, i) => {
        const angle = (i * 4 * Math.PI) / 5 - Math.PI / 2;
        return [middle[0] + Math.cos(angle) * size * 0.8, middle[1] + Math.sin(angle) * size * 0.8];
      });
      line([...points, points[0]], MAGIC, 0.07);
      const ring = (radius) =>
        line(
          Array.from({ length: 49 }, (_, i) => {
            const angle = (i * Math.PI) / 24;
            return [middle[0] + Math.cos(angle) * radius, middle[1] + Math.sin(angle) * radius];
          }),
          MAGIC,
          0.07,
        );
      ring(size * 0.92);
      ring(size * 0.78);
    },
  };

  // These look the same from every side, or are easier to recognize when they stand upright.
  const UPRIGHT = [
    "armor",
    "bones",
    "crystal",
    "gold",
    "mushroom",
    "rubble",
    "sack",
    "stalagmite",
    "statue",
  ];
  const TURNS = { south: 0, west: 1, north: 2, east: 3 };

  /**
   * Draws a piece of furniture at its place.
   * @param {CanvasRenderingContext2D} context - Scaled, so that a tile is 1 by 1.
   * @param {{type: string, x: number, y: number, width: number, height: number, facing: string}} piece
   */
  return (context, { type, x, y, width, height, facing }) => {
    const turns = UPRIGHT.includes(type) ? 0 : TURNS[facing];
    const [across, deep] = turns % 2 === 0 ? [width, height] : [height, width];
    context.save();
    context.lineJoin = "round";
    context.translate(x + width / 2, y + height / 2);
    context.rotate((turns * Math.PI) / 2);
    context.translate(-across / 2, -deep / 2);
    PICTURES[type](createPen(context), across, deep);
    context.restore();
  };
})();
