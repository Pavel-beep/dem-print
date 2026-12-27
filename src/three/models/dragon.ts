import * as THREE from 'three';
import { extrudeCentered, hornMesh, mesh, pedestalGeometry } from '../geometry';
import { resinMaterial, type ResinKind } from '../materials';

/**
 * Миниатюра «Дракон Змеегор»: силуэт, выдавленный в объём, крылья, рога и подставка.
 * Модель стоит на основании (y = 0), смотрит вправо (+X), высота около 105 мм.
 */
export interface DragonOptions {
  /** Без скруглений на выдавленных деталях — для экспорта в STL без разрывов. */
  crisp?: boolean;
}

export function createDragon(kind: ResinKind = 'gray', options: DragonOptions = {}): THREE.Group {
  const mat = resinMaterial(kind);
  const group = new THREE.Group();
  const crisp = options.crisp === true;
  const bevel = crisp ? 0 : 1.6;

  const body = new THREE.Shape();
  body.moveTo(-56, 56); // кончик хвоста
  body.bezierCurveTo(-48, 44, -38, 38, -28, 35);
  body.bezierCurveTo(-24, 40, -20, 46, -14, 50); // спина
  body.bezierCurveTo(-10, 56, -5, 60, 0, 62);
  body.bezierCurveTo(4, 66, 8, 70, 14, 73); // шея
  body.bezierCurveTo(17, 77, 22, 80, 28, 79); // затылок
  body.bezierCurveTo(33, 78, 37, 76, 41, 75); // лоб
  body.bezierCurveTo(44, 74, 47, 72, 48, 70); // переносица
  body.bezierCurveTo(48, 68.5, 47, 67.5, 45, 67.3); // нос
  body.lineTo(38, 68.2); // верхняя губа
  body.bezierCurveTo(36, 68, 34, 67.6, 32, 67); // уголок рта
  body.bezierCurveTo(34, 65.6, 36, 64.6, 38.5, 63.6); // нижняя челюсть
  body.bezierCurveTo(34, 62.6, 30, 61.4, 26, 60);
  body.bezierCurveTo(23, 58.6, 21, 57, 19, 55); // горло
  body.bezierCurveTo(17, 51, 16, 48, 15, 45);
  body.bezierCurveTo(17, 41, 16, 36, 11, 32);
  body.bezierCurveTo(8, 28, 9, 24, 12, 21);
  body.bezierCurveTo(16, 18, 18, 13, 17, 8);
  body.lineTo(29, 8); // лапа
  body.lineTo(29, 11.2);
  body.bezierCurveTo(24, 12, 21, 13.5, 18.5, 15);
  body.bezierCurveTo(15, 16, 11, 17, 8, 18.5);
  body.bezierCurveTo(3, 21, -2, 23, -8, 25);
  body.bezierCurveTo(-14, 22, -24, 22, -34, 28);
  body.bezierCurveTo(-42, 33, -52, 42, -56, 56); // низ хвоста

  const bodyGeo = extrudeCentered(body, 11, bevel, 30);
  bodyGeo.translate(0, 5.5, 0);

  const figure = new THREE.Group();
  figure.add(mesh(bodyGeo, mat));

  // Крыло: перепонка с четырьмя «пальцами».
  const wing = new THREE.Shape();
  wing.moveTo(-2, 54);
  wing.bezierCurveTo(-10, 62, -18, 74, -22, 86); // передний край крыла
  wing.bezierCurveTo(-23, 90, -22, 94, -18, 98); // запястье
  wing.bezierCurveTo(-12, 100, -4, 99, 5, 97); // первый палец
  wing.bezierCurveTo(2, 92, 0, 88, -3, 85); // выемка
  wing.bezierCurveTo(3, 85, 9, 86, 15, 88); // второй палец
  wing.bezierCurveTo(11, 82, 8, 78, 4, 75); // выемка
  wing.bezierCurveTo(9, 75, 15, 74, 20, 73); // третий палец
  wing.bezierCurveTo(14, 69, 10, 66, 6, 64); // выемка
  wing.bezierCurveTo(9, 62, 12, 60, 15, 57); // четвёртый палец
  wing.bezierCurveTo(8, 57, 2, 56, -4, 55); // задний край
  wing.bezierCurveTo(-7, 53.5, -10, 52, -14, 50);
  wing.bezierCurveTo(-10, 50, -6, 52, -2, 54);

  const wingGeo = (scale: number, angle: number, dx: number, dy: number, depth: number, bevel: number, seg: number) => {
    const geo = extrudeCentered(wing, depth, crisp ? 0 : bevel, seg);
    geo.scale(scale, scale, 1);
    const px = -6 * scale;
    const py = 53 * scale;
    geo.translate(-px, -py, 0);
    geo.rotateZ(angle);
    geo.translate(px + dx, py + dy + 5.5, 0);
    geo.computeVertexNormals();
    return geo;
  };

  const nearWing = mesh(wingGeo(1, 0.06, 0, 0, 4.6, 1.25, 28), mat);
  nearWing.position.z = 4.4;
  figure.add(nearWing);

  const farWing = mesh(wingGeo(0.86, 0.16, -17, 1, 4.0, 1.15, 22), mat);
  farWing.position.z = -6.2;
  figure.add(farWing);

  // Передняя лапа с когтями.
  const arm = new THREE.Shape();
  arm.moveTo(8, 45);
  arm.bezierCurveTo(12, 46, 16, 44, 19, 42);
  arm.bezierCurveTo(22, 44, 24, 47, 27, 48);
  arm.bezierCurveTo(25, 45, 24, 43, 23, 41);
  arm.bezierCurveTo(26, 41, 28, 40, 30, 38);
  arm.bezierCurveTo(26, 38, 24, 37, 22, 36);
  arm.bezierCurveTo(19, 35, 16, 35, 13, 36);
  arm.bezierCurveTo(11, 38, 9, 41, 8, 45);

  const armGeo = extrudeCentered(arm, 3.4, crisp ? 0 : 0.9, 18);
  armGeo.translate(0, 5.5, 0);
  const armMesh = mesh(armGeo, mat);
  armMesh.position.z = 5.6;
  figure.add(armMesh);

  // Рога: два длинных загнутых назад и небольшой носовой.
  const hornGeos = [
    hornMesh(new THREE.Vector3(27, 83.5, 5.8), new THREE.Vector3(5, 96, 7.6), 3.0, 16),
    hornMesh(new THREE.Vector3(25, 83, -3.6), new THREE.Vector3(8, 93, -5.0), 2.5, 14),
    hornMesh(new THREE.Vector3(42.5, 77, 0), new THREE.Vector3(46.5, 83.5, 0), 1.6, 12),
  ];
  for (const geo of hornGeos) figure.add(mesh(geo, mat));

  // Клык и глаз.
  const fang = hornMesh(new THREE.Vector3(40.5, 72.6, 4.9), new THREE.Vector3(40, 69.2, 5.0), 1.1, 10);
  figure.add(mesh(fang, mat));
  const eye = mesh(new THREE.SphereGeometry(2.1, 18, 14), mat);
  eye.scale.set(1, 0.85, 0.45);
  eye.position.set(34.5, 78.2, 6.25);
  figure.add(eye);

  // Гребень на спине и хвосте.
  const spikes: [number, number, number][] = [
    [-32, 35.5, 2.1],
    [-23, 44, 2.2],
    [-14, 52.5, 2.2],
    [-5, 59.5, 2.1],
    [4, 65.5, 1.9],
  ];
  for (const [x, y, r] of spikes) {
    const geo = hornMesh(
      new THREE.Vector3(x, y + 5.5, 0),
      new THREE.Vector3(x - 5.5, y + 5.5 + 8.5, 0),
      r,
      10,
    );
    figure.add(mesh(geo, mat));
  }

  group.add(figure);

  // Подставка.
  group.add(mesh(pedestalGeometry(25, 13, 84), mat));

  // Камни у лап.
  const rocks: [number, number, number, number, number][] = [
    [-13, 15.2, 2.5, 6.4, 0.6],
    [5, 14.6, -4, 4.8, 0.6],
    [27, 14.2, 4, 4.2, 0.55],
  ];
  for (const [x, y, z, r, squash] of rocks) {
    const rock = mesh(new THREE.DodecahedronGeometry(r, 0), mat);
    rock.scale.set(1.25, squash, 1);
    rock.position.set(x, y, z);
    rock.rotation.set(0.4, x * 0.13, 0.2);
    group.add(rock);
  }

  return group;
}
