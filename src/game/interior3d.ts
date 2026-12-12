import * as THREE from 'three';
import type { CrewStation } from './types.ts';

export interface Interior3DRenderer {
  isSoftwareGl: boolean;
  draw: (
    ctx: CanvasRenderingContext2D,
    side: number,
    yaw: number,
    pitch: number,
    hatch: number,
    gunEl?: number,
    gunRecoil?: number,
    camOffX?: number,
    camOffY?: number,
    camOffZ?: number,
    camRollZ?: number,
    camPitchOff?: number,
    fovPx?: number,
    hullRelYaw?: number,
    m2Yaw?: number,
    m2El?: number,
    m2Rec?: number,
    station?: CrewStation,
    reloadProgress?: number,
    steerVal?: number,
    hullMgRec?: number
  ) => void;
  dispose: () => void;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createInterior3D(): Interior3DRenderer | null {
  try {
    const isSoftwareGl = detectSoftwareGl();
    let shermanHatchPivot!: THREE.Group;
    let panzerHatchPivot!: THREE.Group;
    let hellcatHatchPivot!: THREE.Group;
    let stugHatchPivot!: THREE.Group;
    let shermanGunPivot!: THREE.Group;
    let shermanRecoilGroup!: THREE.Group;
    let panzerGunPivot!: THREE.Group;
    let panzerRecoilGroup!: THREE.Group;
    let hellcatGunPivot!: THREE.Group;
    let hellcatRecoilGroup!: THREE.Group;
    let hellcatM2YawPivot!: THREE.Group;
    let hellcatM2PitchPivot!: THREE.Group;
    let hellcatM2Recoil!: THREE.Group;
    let hellcatM2Flash!: THREE.Mesh;
    let stugGunPivot!: THREE.Group;
    let stugRecoilGroup!: THREE.Group;
    let tigerHatchPivot!: THREE.Group;
    let tigerGunPivot!: THREE.Group;
    let tigerRecoilGroup!: THREE.Group;
    let t34HatchPivot!: THREE.Group;
    let t34GunPivot!: THREE.Group;
    let t34RecoilGroup!: THREE.Group;
    let kv1HatchPivot!: THREE.Group;
    let kv1GunPivot!: THREE.Group;
    let kv1RecoilGroup!: THREE.Group;
    let gunnerRecoilGroup!: THREE.Group;
    let gunnerWheelEl!: THREE.Mesh;
    let gunnerWheelTrav!: THREE.Mesh;
    let loaderRecoilGroup!: THREE.Group;
    let loaderShellGroup!: THREE.Group;
    let driverLeverL!: THREE.Group;
    let driverLeverR!: THREE.Group;
    let radioMgPivot!: THREE.Group;
    let radioMgFlash!: THREE.Mesh;
    const stationCrewGroups: { faction: 'us' | 'ger' | 'ussr'; group: THREE.Group }[] = [];

    const matCache = new Map<string, THREE.Material>();
    const geoCache = new Map<string, THREE.BufferGeometry>();

    const stdMat = (
      color: number,
      roughness: number,
      metalness = 0,
      side: THREE.Side = THREE.FrontSide,
      emissive = 0,
      emissiveIntensity = 0
    ): THREE.MeshStandardMaterial => {
      const key = `${color}|${roughness}|${metalness}|${side}|${emissive}|${emissiveIntensity}`;
      let mat = matCache.get(key) as THREE.MeshStandardMaterial | undefined;
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color,
          roughness,
          metalness,
          side,
          ...(emissive ? { emissive, emissiveIntensity } : {}),
        });
        matCache.set(key, mat);
      }
      return mat;
    };

    const boxGeo = (w: number, h: number, d: number): THREE.BoxGeometry => {
      const key = `box|${w}|${h}|${d}`;
      let geo = geoCache.get(key) as THREE.BoxGeometry | undefined;
      if (!geo) {
        geo = new THREE.BoxGeometry(w, h, d);
        geoCache.set(key, geo);
      }
      return geo;
    };

    const cylGeo = (
      rt: number,
      rb: number,
      h: number,
      seg = 12,
      hSeg = 1,
      openEnded = false
    ): THREE.CylinderGeometry => {
      const key = `cyl|${rt}|${rb}|${h}|${seg}|${hSeg}|${openEnded ? 1 : 0}`;
      let geo = geoCache.get(key) as THREE.CylinderGeometry | undefined;
      if (!geo) {
        geo = new THREE.CylinderGeometry(rt, rb, h, seg, hSeg, openEnded);
        geoCache.set(key, geo);
      }
      return geo;
    };

    const coneGeo = (r: number, h: number, seg = 12): THREE.ConeGeometry => {
      const key = `cone|${r}|${h}|${seg}`;
      let geo = geoCache.get(key) as THREE.ConeGeometry | undefined;
      if (!geo) {
        geo = new THREE.ConeGeometry(r, h, seg);
        geoCache.set(key, geo);
      }
      return geo;
    };

    const sphereGeo = (
      r: number,
      ws = 12,
      hs = 12,
      phiStart = 0,
      phiLength = Math.PI * 2,
      thetaStart = 0,
      thetaLength = Math.PI
    ): THREE.SphereGeometry => {
      const key = `sph|${r}|${ws}|${hs}|${phiStart}|${phiLength}|${thetaStart}|${thetaLength}`;
      let geo = geoCache.get(key) as THREE.SphereGeometry | undefined;
      if (!geo) {
        geo = new THREE.SphereGeometry(r, ws, hs, phiStart, phiLength, thetaStart, thetaLength);
        geoCache.set(key, geo);
      }
      return geo;
    };

    const torusGeo = (r: number, tube: number, rs = 8, ts = 16, arc = Math.PI * 2): THREE.TorusGeometry => {
      const key = `tor|${r}|${tube}|${rs}|${ts}|${arc}`;
      let geo = geoCache.get(key) as THREE.TorusGeometry | undefined;
      if (!geo) {
        geo = new THREE.TorusGeometry(r, tube, rs, ts, arc);
        geoCache.set(key, geo);
      }
      return geo;
    };

    function createArmoredGlassMaterial(): THREE.Material {
      const key = isSoftwareGl ? 'glass-sw' : 'glass-hw';
      const existing = matCache.get(key);
      if (existing) return existing;
      const mat = isSoftwareGl
        ? new THREE.MeshStandardMaterial({
            color: 0x6ba398,
            transparent: true,
            opacity: 0.44,
            roughness: 0.16,
            metalness: 0.25,
          })
        : new THREE.MeshPhysicalMaterial({
            color: 0x6ba398,
            transparent: true,
            opacity: 0.42,
            roughness: 0.12,
            metalness: 0.1,
            reflectivity: 0.85,
            clearcoat: 1.0,
            clearcoatRoughness: 0.08,
          });
      matCache.set(key, mat);
      return mat;
    }

    function buildShell75(isPanzer: boolean): THREE.Group {
      const shellGroup = new THREE.Group();
      const brassMat = stdMat(isPanzer ? 0x9b8238 : 0xb5943b, 0.35, 0.82);
      const tipMat = stdMat(isPanzer ? 0x2a2e2b : 0x3b4228, 0.55, 0.5);
      const bandMat = stdMat(0xb86b35, 0.4, 0.78);

      const casing = new THREE.Mesh(cylGeo(0.022, 0.025, 0.24, 12), brassMat);
      casing.position.y = 0.12;
      shellGroup.add(casing);

      const rim = new THREE.Mesh(cylGeo(0.028, 0.028, 0.015, 12), brassMat);
      rim.position.y = 0.008;
      shellGroup.add(rim);

      const band = new THREE.Mesh(cylGeo(0.023, 0.023, 0.014, 12), bandMat);
      band.position.y = 0.245;
      shellGroup.add(band);

      const projectile = new THREE.Mesh(coneGeo(0.022, 0.085, 12), tipMat);
      projectile.position.y = 0.295;
      shellGroup.add(projectile);

      return shellGroup;
    }

    function buildFireExtinguisher(): THREE.Group {
      const ext = new THREE.Group();
      const bodyMat = stdMat(0x8e261f, 0.48, 0.35);
      const brassMat = stdMat(0xb5943b, 0.35, 0.8);
      const clampMat = stdMat(0x1f211e, 0.55, 0.72);
      const cyl = new THREE.Mesh(cylGeo(0.038, 0.038, 0.26, 10), bodyMat);
      ext.add(cyl);
      const cap = new THREE.Mesh(cylGeo(0.022, 0.036, 0.04, 10), brassMat);
      cap.position.y = 0.145;
      ext.add(cap);
      const valve = new THREE.Mesh(boxGeo(0.05, 0.025, 0.022), brassMat);
      valve.position.set(0.015, 0.17, 0);
      ext.add(valve);
      for (const cy of [-0.07, 0.07]) {
        const strap = new THREE.Mesh(torusGeo(0.041, 0.007, 6, 12), clampMat);
        strap.rotation.x = Math.PI / 2;
        strap.position.y = cy;
        ext.add(strap);
      }
      return ext;
    }

    function buildIntercomBox(): THREE.Group {
      const box = new THREE.Group();
      const casingMat = stdMat(0x232623, 0.58, 0.65);
      const brassMat = stdMat(0xa68634, 0.4, 0.78);
      const glowMat = stdMat(0x38bdf8, 0.3, 0, THREE.FrontSide, 0x0ea5e9, 0.65);
      const body = new THREE.Mesh(boxGeo(0.14, 0.11, 0.055), casingMat);
      box.add(body);
      const switchKnob = new THREE.Mesh(cylGeo(0.012, 0.012, 0.024, 8), brassMat);
      switchKnob.rotation.x = Math.PI / 2;
      switchKnob.position.set(-0.03, 0.01, 0.032);
      box.add(switchKnob);
      const lampLed = new THREE.Mesh(cylGeo(0.009, 0.009, 0.012, 8), glowMat);
      lampLed.rotation.x = Math.PI / 2;
      lampLed.position.set(0.035, 0.022, 0.03);
      box.add(lampLed);
      const cord = new THREE.Mesh(torusGeo(0.042, 0.006, 6, 12, Math.PI * 1.2), casingMat);
      cord.position.set(0.02, -0.068, 0.015);
      box.add(cord);
      return box;
    }

    function buildDomeLight(): THREE.Group {
      const fixture = new THREE.Group();
      const rim = new THREE.Mesh(cylGeo(0.052, 0.056, 0.024, 12), stdMat(0x262825, 0.5, 0.7));
      fixture.add(rim);
      const bulb = new THREE.Mesh(
        sphereGeo(0.038, 10, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
        stdMat(0xffe4b5, 0.25, 0, THREE.FrontSide, 0xffb347, 0.85)
      );
      bulb.position.y = -0.008;
      fixture.add(bulb);
      return fixture;
    }

    function buildDetailedBreech(isPanzer: boolean): THREE.Group {
      const breech = new THREE.Group();
      const frameMat = stdMat(isPanzer ? 0x262928 : 0x2c3026, 0.55, 0.75);
      const steelMat = stdMat(0x171918, 0.38, 0.88);
      const brassMat = stdMat(0xa68634, 0.4, 0.8);

      const housing = new THREE.Mesh(boxGeo(0.28, 0.26, 0.46), frameMat);
      breech.add(housing);

      const breechBlock = new THREE.Mesh(boxGeo(0.2, 0.18, 0.12), steelMat);
      breechBlock.position.set(0, 0.01, 0.24);
      breech.add(breechBlock);

      const wedge = new THREE.Mesh(boxGeo(0.16, 0.04, 0.16), steelMat);
      wedge.position.set(0, -0.05, 0.26);
      breech.add(wedge);

      const lever = new THREE.Mesh(boxGeo(0.025, 0.14, 0.025), brassMat);
      lever.position.set(isPanzer ? -0.14 : 0.14, 0.06, 0.28);
      lever.rotation.x = 0.35;
      breech.add(lever);

      [-0.085, 0.085].forEach((xOff) => {
        const cyl = new THREE.Mesh(cylGeo(0.024, 0.024, 0.42, 10), steelMat);
        cyl.rotation.x = Math.PI / 2;
        cyl.position.set(xOff, 0.155, -0.02);
        breech.add(cyl);

        const cap = new THREE.Mesh(cylGeo(0.028, 0.028, 0.03, 10), brassMat);
        cap.rotation.x = Math.PI / 2;
        cap.position.set(xOff, 0.155, 0.19);
        breech.add(cap);
      });

      const tray = new THREE.Mesh(boxGeo(0.24, 0.025, 0.34), frameMat);
      tray.position.set(0, -0.14, 0.14);
      breech.add(tray);

      const catcherBag = new THREE.Mesh(
        boxGeo(0.2, 0.18, 0.22),
        stdMat(isPanzer ? 0x262822 : 0x3b3d2c, 0.92)
      );
      catcherBag.position.set(0, -0.24, 0.22);
      breech.add(catcherBag);

      [-0.175, 0.175].forEach((xOff) => {
        const rail = new THREE.Mesh(boxGeo(0.018, 0.022, 0.5), steelMat);
        rail.position.set(xOff, 0.02, 0.14);
        breech.add(rail);
        const post = new THREE.Mesh(boxGeo(0.018, 0.24, 0.022), steelMat);
        post.position.set(xOff, -0.09, 0.37);
        breech.add(post);
      });
      const guardRear = new THREE.Mesh(boxGeo(0.36, 0.022, 0.022), steelMat);
      guardRear.position.set(0, -0.19, 0.37);
      breech.add(guardRear);

      const gaugeBody = new THREE.Mesh(cylGeo(0.032, 0.032, 0.022, 14), brassMat);
      gaugeBody.rotation.x = Math.PI / 2;
      gaugeBody.position.set(isPanzer ? 0.13 : -0.13, 0.11, 0.2);
      breech.add(gaugeBody);
      const gaugeFace = new THREE.Mesh(
        cylGeo(0.026, 0.026, 0.006, 14),
        stdMat(0xe6e4d5, 0.4, 0, THREE.FrontSide, 0x2a2414, 1)
      );
      gaugeFace.rotation.x = Math.PI / 2;
      gaugeFace.position.set(isPanzer ? 0.13 : -0.13, 0.11, 0.212);
      breech.add(gaugeFace);

      return breech;
    }

    function buildCrewMember(uniformHex: number, gearHex: number, helmetHex: number): THREE.Group {
      const crew = new THREE.Group();
      const uniformMat = stdMat(uniformHex, 0.85);
      const gearMat = stdMat(gearHex, 0.75, 0.25);
      const skinMat = stdMat(0xc99b76, 0.7);
      const helmetMat = stdMat(helmetHex, 0.6, 0.35);

      [-0.105, 0.105].forEach((xOff) => {
        const thigh = new THREE.Mesh(boxGeo(0.13, 0.13, 0.3), uniformMat);
        thigh.position.set(xOff, -0.15, -0.11);
        crew.add(thigh);

        const shin = new THREE.Mesh(boxGeo(0.115, 0.25, 0.115), gearMat);
        shin.position.set(xOff, -0.28, -0.23);
        crew.add(shin);
      });

      const torso = new THREE.Mesh(boxGeo(0.34, 0.38, 0.23), uniformMat);
      torso.position.set(0, 0.05, 0);
      crew.add(torso);

      const harness = new THREE.Mesh(boxGeo(0.37, 0.18, 0.25), gearMat);
      harness.position.set(0, 0.11, 0);
      crew.add(harness);

      [-0.205, 0.205].forEach((xOff) => {
        const arm = new THREE.Mesh(boxGeo(0.105, 0.105, 0.27), uniformMat);
        arm.position.set(xOff, 0.06, -0.14);
        arm.rotation.x = 0.22;
        crew.add(arm);
      });

      const head = new THREE.Mesh(sphereGeo(0.105, 12, 12), skinMat);
      head.position.set(0, 0.32, -0.01);
      crew.add(head);

      const helmet = new THREE.Mesh(
        sphereGeo(0.122, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.64),
        helmetMat
      );
      helmet.position.set(0, 0.335, -0.01);
      crew.add(helmet);

      [-0.115, 0.115].forEach((xOff) => {
        const earCup = new THREE.Mesh(cylGeo(0.036, 0.036, 0.028, 10), gearMat);
        earCup.rotation.z = Math.PI / 2;
        earCup.position.set(xOff, 0.32, -0.01);
        crew.add(earCup);
      });
      const throatMic = new THREE.Mesh(cylGeo(0.075, 0.075, 0.025, 10), gearMat);
      throatMic.position.set(0, 0.23, 0);
      crew.add(throatMic);
      [-0.18, 0.18].forEach((xOff) => {
        const glove = new THREE.Mesh(boxGeo(0.085, 0.085, 0.095), gearMat);
        glove.position.set(xOff, 0.04, -0.29);
        crew.add(glove);
      });

      crew.scale.setScalar(1.35);
      return crew;
    }

    function buildShermanCupola(): THREE.Group {
      const group = new THREE.Group();

      const ivoryMat = stdMat(0x827f74, 0.8, 0.08);
      const oliveMat = stdMat(0x5b6335, 0.78, 0.06);
      const oliveDarkMat = stdMat(0x4d552c, 0.76, 0.1);
      const darkMetalMat = stdMat(0x1b1d19, 0.5, 0.72);
      const padMat = stdMat(0x1a1410, 0.92);
      const glassMat = createArmoredGlassMaterial();

      const cupolaOuterCollar = new THREE.Mesh(cylGeo(0.49, 0.55, 0.18, 20, 1, true), oliveMat);
      cupolaOuterCollar.position.y = -0.14;
      group.add(cupolaOuterCollar);
      const cupolaInnerCollar = new THREE.Mesh(
        cylGeo(0.46, 0.46, 0.18, 20, 1, true),
        stdMat(0x827f74, 0.8, 0.08, THREE.BackSide)
      );
      cupolaInnerCollar.position.y = -0.14;
      group.add(cupolaInnerCollar);

      const turretInterior = new THREE.Group();
      turretInterior.position.set(-0.24, -0.22, -0.42);
      group.add(turretInterior);

      // Exterior armored Sherman turret roof with cutout centered on cupola (0.24, 0.42 in turretInterior space)
      const shermanRoofShape = new THREE.Shape();
      shermanRoofShape.moveTo(-0.84, -1.08);
      shermanRoofShape.quadraticCurveTo(0, -1.24, 0.84, -1.08);
      shermanRoofShape.quadraticCurveTo(1.22, -0.45, 1.14, 0.32);
      shermanRoofShape.quadraticCurveTo(1.06, 1.08, 0.56, 1.24);
      shermanRoofShape.lineTo(-0.56, 1.24);
      shermanRoofShape.quadraticCurveTo(-1.06, 1.08, -1.14, 0.32);
      shermanRoofShape.quadraticCurveTo(-1.22, -0.45, -0.84, -1.08);
      const shermanCupolaHole = new THREE.Path();
      shermanCupolaHole.absarc(0.24, -0.42, 0.45, 0, Math.PI * 2, true);
      shermanRoofShape.holes.push(shermanCupolaHole);

      const shermanRoofGeo = new THREE.ExtrudeGeometry(shermanRoofShape, {
        depth: 0.055,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.015,
        bevelSegments: 1,
        curveSegments: 16,
      });
      shermanRoofGeo.rotateX(-Math.PI / 2);
      const shermanRoofExt = new THREE.Mesh(shermanRoofGeo, oliveMat);
      shermanRoofExt.position.y = -0.02;
      turretInterior.add(shermanRoofExt);

      const shermanCeilGeo = new THREE.ShapeGeometry(shermanRoofShape, 16);
      shermanCeilGeo.rotateX(-Math.PI / 2);
      const shermanRoofInt = new THREE.Mesh(shermanCeilGeo, stdMat(0x827f74, 0.8, 0.08, THREE.BackSide));
      shermanRoofInt.position.y = -0.024;
      turretInterior.add(shermanRoofInt);

      // Exterior roof details & forward barrel/mantlet so open-hatch view sees painted armor
      const loaderHatchClosed = new THREE.Mesh(cylGeo(0.27, 0.28, 0.032, 16), oliveMat);
      loaderHatchClosed.position.set(-0.36, 0.048, 0.06);
      turretInterior.add(loaderHatchClosed);
      const loaderHatchRim = new THREE.Mesh(torusGeo(0.28, 0.022, 6, 16), oliveMat);
      loaderHatchRim.rotation.x = Math.PI / 2;
      loaderHatchRim.position.set(-0.36, 0.042, 0.06);
      turretInterior.add(loaderHatchRim);
      const ventCap = new THREE.Mesh(cylGeo(0.11, 0.13, 0.035, 12), oliveMat);
      ventCap.position.set(-0.18, 0.048, -0.68);
      turretInterior.add(ventCap);

      const shermanTurretFront = new THREE.Mesh(boxGeo(1.36, 0.26, 0.28), oliveMat);
      shermanTurretFront.position.set(0, -0.09, -1.24);
      turretInterior.add(shermanTurretFront);

      shermanGunPivot = new THREE.Group();
      shermanGunPivot.position.set(0, -0.09, -1.32);
      turretInterior.add(shermanGunPivot);

      const shermanMantlet = new THREE.Mesh(boxGeo(0.78, 0.24, 0.24), oliveDarkMat);
      shermanMantlet.position.set(0, 0, -0.1);
      shermanGunPivot.add(shermanMantlet);
      const shermanMantletShield = new THREE.Mesh(cylGeo(0.14, 0.14, 0.78, 12), oliveDarkMat);
      shermanMantletShield.rotation.z = Math.PI / 2;
      shermanMantletShield.position.set(0, 0, -0.04);
      shermanGunPivot.add(shermanMantletShield);

      shermanRecoilGroup = new THREE.Group();
      shermanGunPivot.add(shermanRecoilGroup);

      const shermanBarrel = new THREE.Mesh(cylGeo(0.064, 0.076, 2.35, 12), oliveDarkMat);
      shermanBarrel.rotation.x = Math.PI / 2;
      shermanBarrel.position.set(0, 0, -1.29);
      shermanRecoilGroup.add(shermanBarrel);
      const shermanMuzzleCollar = new THREE.Mesh(cylGeo(0.076, 0.076, 0.1, 12), oliveMat);
      shermanMuzzleCollar.rotation.x = Math.PI / 2;
      shermanMuzzleCollar.position.set(0, 0, -2.44);
      shermanRecoilGroup.add(shermanMuzzleCollar);

      const turretOuterWall = new THREE.Mesh(cylGeo(1.135, 1.16, 0.72, 22, 1, true), oliveMat);
      turretOuterWall.position.y = -0.4;
      turretInterior.add(turretOuterWall);

      const wallMat = stdMat(0x827f74, 0.8, 0.08, THREE.BackSide);
      const turretWall = new THREE.Mesh(cylGeo(1.12, 1.12, 0.74, 22, 1, true), wallMat);
      turretWall.position.y = -0.4;
      turretInterior.add(turretWall);

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rib = new THREE.Mesh(boxGeo(0.04, 0.68, 0.04), darkMetalMat);
        rib.position.set(Math.sin(a) * 1.09, -0.4, Math.cos(a) * 1.09);
        rib.rotation.y = a;
        turretInterior.add(rib);
      }

      const cmdSeat = new THREE.Mesh(boxGeo(0.38, 0.06, 0.34), padMat);
      cmdSeat.position.set(0.24, -0.62, 0.38);
      turretInterior.add(cmdSeat);
      const cmdBack = new THREE.Mesh(boxGeo(0.36, 0.28, 0.06), padMat);
      cmdBack.position.set(0.24, -0.44, 0.54);
      turretInterior.add(cmdBack);
      const cmdStrut = new THREE.Mesh(cylGeo(0.022, 0.022, 0.55, 8), darkMetalMat);
      cmdStrut.position.set(0.24, -0.9, 0.45);
      turretInterior.add(cmdStrut);

      const turretRing = new THREE.Mesh(torusGeo(1.08, 0.038, 10, 32), darkMetalMat);
      turretRing.rotation.x = Math.PI / 2;
      turretRing.position.y = -0.74;
      turretInterior.add(turretRing);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const tooth = new THREE.Mesh(boxGeo(0.04, 0.03, 0.045), darkMetalMat);
        tooth.position.set(Math.cos(a) * 1.03, -0.74, Math.sin(a) * 1.03);
        tooth.rotation.y = -a;
        turretInterior.add(tooth);
      }

      const basketFloor = new THREE.Mesh(
        cylGeo(0.98, 0.98, 0.04, 24),
        stdMat(0x3b3c38, 0.85, 0.4)
      );
      basketFloor.position.y = -1.48;
      turretInterior.add(basketFloor);
      for (let i = -2; i <= 2; i++) {
        const strip = new THREE.Mesh(boxGeo(1.3, 0.012, 0.06), darkMetalMat);
        strip.position.set(0, -1.456, i * 0.26);
        turretInterior.add(strip);
      }
      const basketTopRim = new THREE.Mesh(torusGeo(0.97, 0.02, 8, 28), darkMetalMat);
      basketTopRim.rotation.x = Math.PI / 2;
      basketTopRim.position.y = -0.88;
      turretInterior.add(basketTopRim);

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const bar = new THREE.Mesh(cylGeo(0.016, 0.016, 0.76, 8), darkMetalMat);
        bar.position.set(Math.cos(a) * 0.97, -1.1, Math.sin(a) * 0.97);
        turretInterior.add(bar);
      }

      const shermanBreech = buildDetailedBreech(false);
      shermanBreech.position.set(0, -0.22, 0.52);
      shermanRecoilGroup.add(shermanBreech);

      const coaxBody = new THREE.Mesh(boxGeo(0.11, 0.13, 0.52), darkMetalMat);
      coaxBody.position.set(-0.26, -0.21, 0.56);
      shermanRecoilGroup.add(coaxBody);
      const coaxBarrel = new THREE.Mesh(cylGeo(0.024, 0.024, 0.28, 10), darkMetalMat);
      coaxBarrel.rotation.x = Math.PI / 2;
      coaxBarrel.position.set(-0.26, -0.2, 0.28);
      shermanRecoilGroup.add(coaxBarrel);

      const ammoBox = new THREE.Mesh(boxGeo(0.12, 0.16, 0.22), oliveMat);
      ammoBox.position.set(-0.36, -0.23, 0.6);
      shermanRecoilGroup.add(ammoBox);

      const radioRack = new THREE.Mesh(boxGeo(0.68, 0.36, 0.28), darkMetalMat);
      radioRack.position.set(0.05, -0.26, 0.88);
      turretInterior.add(radioRack);

      const radioFace = new THREE.Mesh(boxGeo(0.62, 0.3, 0.03), oliveMat);
      radioFace.position.set(0.05, -0.26, 0.73);
      turretInterior.add(radioFace);

      const amberDialMat = stdMat(0xffb347, 0.3, 0, THREE.FrontSide, 0xd97706, 0.75);
      const brassKnobMat = stdMat(0x9c823c, 0.4, 0.8);
      [-0.14, 0.18].forEach((rx) => {
        const dial = new THREE.Mesh(cylGeo(0.042, 0.042, 0.016, 14), amberDialMat);
        dial.rotation.x = Math.PI / 2;
        dial.position.set(0.05 + rx, -0.2, 0.712);
        turretInterior.add(dial);
        const knob = new THREE.Mesh(cylGeo(0.02, 0.02, 0.024, 10), brassKnobMat);
        knob.rotation.x = Math.PI / 2;
        knob.position.set(0.05 + rx, -0.31, 0.71);
        turretInterior.add(knob);
      });
      const micCord = new THREE.Mesh(torusGeo(0.06, 0.008, 6, 14, Math.PI * 1.3), darkMetalMat);
      micCord.position.set(-0.18, -0.36, 0.7);
      turretInterior.add(micCord);

      for (let i = 0; i < 10; i++) {
        const sh = buildShell75(false);
        sh.position.set(-0.78 + i * 0.085, -1.46, 0.28);
        turretInterior.add(sh);
      }
      for (let i = 0; i < 6; i++) {
        const sh = buildShell75(false);
        sh.position.set(0.55, -1.46, -0.45 + i * 0.09);
        turretInterior.add(sh);
      }
      const readyRackBracket = new THREE.Mesh(boxGeo(0.12, 0.04, 0.55), darkMetalMat);
      readyRackBracket.position.set(-0.92, -0.82, -0.1);
      turretInterior.add(readyRackBracket);
      const readyStrap = new THREE.Mesh(boxGeo(0.13, 0.025, 0.56), oliveMat);
      readyStrap.position.set(-0.92, -0.62, -0.1);
      turretInterior.add(readyStrap);
      for (let i = 0; i < 5; i++) {
        const sh = buildShell75(false);
        sh.position.set(-0.92, -0.8, -0.3 + i * 0.1);
        turretInterior.add(sh);
      }

      const gunner = buildCrewMember(0x5c533c, 0x26241a, 0x211a14);
      gunner.position.set(0.24, -0.9, -0.4);
      turretInterior.add(gunner);

      const elevWheel = new THREE.Mesh(torusGeo(0.085, 0.013, 8, 16), darkMetalMat);
      elevWheel.position.set(0.16, -0.6, -0.68);
      turretInterior.add(elevWheel);
      const elevSpoke = new THREE.Mesh(boxGeo(0.16, 0.014, 0.014), brassKnobMat);
      elevSpoke.position.set(0.16, -0.6, -0.68);
      turretInterior.add(elevSpoke);
      const elevCrank = new THREE.Mesh(cylGeo(0.012, 0.012, 0.045, 8), brassKnobMat);
      elevCrank.rotation.x = Math.PI / 2;
      elevCrank.position.set(0.23, -0.6, -0.65);
      turretInterior.add(elevCrank);

      const travWheel = new THREE.Mesh(torusGeo(0.075, 0.012, 8, 16), darkMetalMat);
      travWheel.rotation.y = Math.PI / 3;
      travWheel.position.set(0.36, -0.7, -0.6);
      turretInterior.add(travWheel);

      const gunnerSight = new THREE.Mesh(boxGeo(0.095, 0.22, 0.12), darkMetalMat);
      gunnerSight.position.set(0.26, -0.22, 0.57);
      shermanGunPivot.add(gunnerSight);
      const browPad = new THREE.Mesh(cylGeo(0.04, 0.045, 0.06, 10), padMat);
      browPad.rotation.x = Math.PI / 2;
      browPad.position.set(0.26, -0.2, 0.65);
      shermanGunPivot.add(browPad);

      const loader = buildCrewMember(0x5c533c, 0x26241a, 0x211a14);
      loader.position.set(-0.42, -1.0, -0.2);
      loader.rotation.y = -0.65;
      turretInterior.add(loader);

      // Enriched Sherman interior equipment: azimuth degree placard, traverse pump, spare periscope box, extinguisher, intercom & dome light
      const shAzRing = new THREE.Mesh(
        cylGeo(0.044, 0.044, 0.016, 14),
        stdMat(0xe6e4d5, 0.35, 0, THREE.FrontSide, 0xfbbf24, 0.45)
      );
      shAzRing.rotation.x = Math.PI / 2;
      shAzRing.position.set(0.42, -0.44, -0.78);
      turretInterior.add(shAzRing);
      const hydPump = new THREE.Mesh(cylGeo(0.038, 0.042, 0.24, 10), darkMetalMat);
      hydPump.position.set(0.46, -0.72, -0.58);
      turretInterior.add(hydPump);
      const hydLever = new THREE.Mesh(boxGeo(0.02, 0.16, 0.02), brassKnobMat);
      hydLever.position.set(0.42, -0.58, -0.52);
      hydLever.rotation.x = 0.35;
      turretInterior.add(hydLever);
      const sparePeriBox = new THREE.Mesh(boxGeo(0.12, 0.26, 0.34), oliveDarkMat);
      sparePeriBox.position.set(-0.98, -0.34, 0.22);
      turretInterior.add(sparePeriBox);
      const shExt = buildFireExtinguisher();
      shExt.position.set(0.88, -0.46, 0.36);
      turretInterior.add(shExt);
      const shIntercom = buildIntercomBox();
      shIntercom.position.set(0.82, -0.22, -0.28);
      shIntercom.rotation.y = -Math.PI / 2;
      turretInterior.add(shIntercom);
      const shDome = buildDomeLight();
      shDome.position.set(-0.22, -0.045, -0.32);
      turretInterior.add(shDome);

      const padRing = new THREE.Mesh(torusGeo(0.45, 0.038, 12, 32), padMat);
      padRing.rotation.x = Math.PI / 2;
      padRing.position.y = -0.09;
      group.add(padRing);

      const numBlocks = 6;
      const radius = 0.48;
      const blockY = 0.01;
      const blockH = 0.105;

      for (let i = 0; i < numBlocks; i++) {
        const angle = (i / numBlocks) * Math.PI * 2;
        const pillarAngle = angle + Math.PI / numBlocks;

        const pillar = new THREE.Mesh(boxGeo(0.22, blockH + 0.03, 0.085), ivoryMat);
        pillar.position.set(Math.sin(pillarAngle) * radius, blockY, -Math.cos(pillarAngle) * radius);
        pillar.rotation.y = -pillarAngle;
        group.add(pillar);

        const outerPillar = new THREE.Mesh(boxGeo(0.24, blockH + 0.03, 0.03), oliveMat);
        outerPillar.position.set(Math.sin(pillarAngle) * (radius + 0.045), blockY, -Math.cos(pillarAngle) * (radius + 0.045));
        outerPillar.rotation.y = -pillarAngle;
        group.add(outerPillar);

        const glass = new THREE.Mesh(boxGeo(0.22, blockH - 0.015, 0.028), glassMat);
        glass.position.set(Math.sin(angle) * radius, blockY, -Math.cos(angle) * radius);
        glass.rotation.y = -angle;
        group.add(glass);

        const frameTop = new THREE.Mesh(boxGeo(0.26, 0.022, 0.075), darkMetalMat);
        frameTop.position.set(Math.sin(angle) * radius, blockY + blockH / 2, -Math.cos(angle) * radius);
        frameTop.rotation.y = -angle;
        group.add(frameTop);

        const frameBot = new THREE.Mesh(boxGeo(0.26, 0.022, 0.075), darkMetalMat);
        frameBot.position.set(Math.sin(angle) * radius, blockY - blockH / 2, -Math.cos(angle) * radius);
        frameBot.rotation.y = -angle;
        group.add(frameBot);
      }

      const topRing = new THREE.Mesh(torusGeo(0.47, 0.045, 12, 32), ivoryMat);
      topRing.rotation.x = Math.PI / 2;
      topRing.position.y = 0.085;
      group.add(topRing);

      shermanHatchPivot = new THREE.Group();
      shermanHatchPivot.position.set(0, 0.11, 0.46);

      const hatchLidOuter = new THREE.Mesh(cylGeo(0.47, 0.49, 0.045, 28), oliveMat);
      hatchLidOuter.position.set(0, 0.02, -0.46);
      shermanHatchPivot.add(hatchLidOuter);

      const hatchLidInner = new THREE.Mesh(cylGeo(0.44, 0.44, 0.015, 28), ivoryMat);
      hatchLidInner.position.set(0, -0.005, -0.46);
      shermanHatchPivot.add(hatchLidInner);

      const innerPad = new THREE.Mesh(cylGeo(0.28, 0.28, 0.022, 20), padMat);
      innerPad.position.set(0, -0.015, -0.46);
      shermanHatchPivot.add(innerPad);

      const handle = new THREE.Mesh(torusGeo(0.055, 0.01, 8, 16, Math.PI), darkMetalMat);
      handle.position.set(0, -0.02, -0.78);
      handle.rotation.x = Math.PI;
      shermanHatchPivot.add(handle);

      group.add(shermanHatchPivot);
      return group;
    }

    function buildPanzerCupola(): THREE.Group {
      const group = new THREE.Group();

      const dunkelgelbMat = stdMat(0xb19a5e, 0.78, 0.06);
      const dunkelgelbDarkMat = stdMat(0x9b854d, 0.76, 0.1);
      const interiorGrayMat = stdMat(0x282a2c, 0.68, 0.4);
      const steelMat = stdMat(0x16181a, 0.45, 0.8);
      const rubberMat = stdMat(0x121212, 0.92);
      const glassMat = createArmoredGlassMaterial();

      const baseMat = stdMat(0x232527, 0.68, 0.4, THREE.BackSide);
      const baseCyl = new THREE.Mesh(cylGeo(0.46, 0.56, 0.18, 18, 1, true), baseMat);
      baseCyl.position.y = -0.17;
      group.add(baseCyl);

      const outerCupolaCyl = new THREE.Mesh(cylGeo(0.49, 0.59, 0.2, 18, 1, true), dunkelgelbMat);
      outerCupolaCyl.position.y = -0.16;
      group.add(outerCupolaCyl);

      const turretInterior = new THREE.Group();
      turretInterior.position.set(0, -0.24, -0.45);
      group.add(turretInterior);

      // Exterior Panzer IV Ausf. H armored turret roof with cupola cutout centered at (0, 0.45 in turretInterior space)
      const panzerRoofShape = new THREE.Shape();
      panzerRoofShape.moveTo(-0.96, -1.16);
      panzerRoofShape.lineTo(0.96, -1.16);
      panzerRoofShape.lineTo(1.18, -0.15);
      panzerRoofShape.lineTo(1.16, 0.45);
      panzerRoofShape.lineTo(0.8, 1.18);
      panzerRoofShape.lineTo(-0.8, 1.18);
      panzerRoofShape.lineTo(-1.16, 0.45);
      panzerRoofShape.lineTo(-1.18, -0.15);
      panzerRoofShape.closePath();
      const panzerCupolaHole = new THREE.Path();
      panzerCupolaHole.absarc(0, -0.45, 0.45, 0, Math.PI * 2, true);
      panzerRoofShape.holes.push(panzerCupolaHole);

      const panzerRoofGeo = new THREE.ExtrudeGeometry(panzerRoofShape, {
        depth: 0.05,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.012,
        bevelSegments: 1,
        curveSegments: 16,
      });
      panzerRoofGeo.rotateX(-Math.PI / 2);
      const panzerRoofExt = new THREE.Mesh(panzerRoofGeo, dunkelgelbMat);
      panzerRoofExt.position.y = -0.02;
      turretInterior.add(panzerRoofExt);

      const panzerCeilGeo = new THREE.ShapeGeometry(panzerRoofShape, 16);
      panzerCeilGeo.rotateX(-Math.PI / 2);
      const panzerRoofInt = new THREE.Mesh(panzerCeilGeo, stdMat(0x232527, 0.68, 0.4, THREE.BackSide));
      panzerRoofInt.position.y = -0.024;
      turretInterior.add(panzerRoofInt);

      // Panzer IV exterior turret front slope, mantlet, roof ventilator & KwK 40 barrel
      const pzRoofFan = new THREE.Mesh(cylGeo(0.14, 0.16, 0.04, 12), dunkelgelbMat);
      pzRoofFan.position.set(0, 0.045, -0.42);
      turretInterior.add(pzRoofFan);
      const pzTurretFront = new THREE.Mesh(boxGeo(1.48, 0.24, 0.26), dunkelgelbMat);
      pzTurretFront.position.set(0, -0.09, -1.2);
      turretInterior.add(pzTurretFront);

      panzerGunPivot = new THREE.Group();
      panzerGunPivot.position.set(0, -0.09, -1.32);
      turretInterior.add(panzerGunPivot);

      const pzMantlet = new THREE.Mesh(boxGeo(0.84, 0.22, 0.28), dunkelgelbDarkMat);
      pzMantlet.position.set(0, 0, -0.08);
      panzerGunPivot.add(pzMantlet);
      const pzMantletCollar = new THREE.Mesh(cylGeo(0.13, 0.13, 0.84, 12), dunkelgelbDarkMat);
      pzMantletCollar.rotation.z = Math.PI / 2;
      pzMantletCollar.position.set(0, 0, -0.02);
      panzerGunPivot.add(pzMantletCollar);

      panzerRecoilGroup = new THREE.Group();
      panzerGunPivot.add(panzerRecoilGroup);

      const pzBarrel = new THREE.Mesh(cylGeo(0.056, 0.068, 2.55, 12), dunkelgelbDarkMat);
      pzBarrel.rotation.x = Math.PI / 2;
      pzBarrel.position.set(0, 0, -1.38);
      panzerRecoilGroup.add(pzBarrel);
      const pzMuzzleBrake = new THREE.Mesh(cylGeo(0.095, 0.095, 0.22, 12), steelMat);
      pzMuzzleBrake.rotation.x = Math.PI / 2;
      pzMuzzleBrake.position.set(0, 0, -2.7);
      panzerRecoilGroup.add(pzMuzzleBrake);

      const pzTurretOuterWall = new THREE.Mesh(cylGeo(1.095, 1.14, 0.68, 20, 1, true), dunkelgelbMat);
      pzTurretOuterWall.position.y = -0.39;
      turretInterior.add(pzTurretOuterWall);

      const upperMat = stdMat(0x6e6c62, 0.78, 0.12, THREE.BackSide);
      const upperTurretWall = new THREE.Mesh(cylGeo(1.08, 1.08, 0.7, 20, 1, true), upperMat);
      upperTurretWall.position.y = -0.39;
      turretInterior.add(upperTurretWall);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rib = new THREE.Mesh(boxGeo(0.036, 0.64, 0.04), interiorGrayMat);
        rib.position.set(Math.sin(a) * 1.05, -0.39, Math.cos(a) * 1.05);
        rib.rotation.y = a;
        turretInterior.add(rib);
      }

      const cmdSeat = new THREE.Mesh(boxGeo(0.36, 0.06, 0.34), steelMat);
      cmdSeat.position.set(0, -0.64, 0.42);
      turretInterior.add(cmdSeat);
      const cmdBack = new THREE.Mesh(boxGeo(0.34, 0.26, 0.05), steelMat);
      cmdBack.position.set(0, -0.48, 0.58);
      turretInterior.add(cmdBack);
      const cmdPost = new THREE.Mesh(cylGeo(0.022, 0.022, 0.55, 8), steelMat);
      cmdPost.position.set(0, -0.92, 0.48);
      turretInterior.add(cmdPost);

      const turretRing = new THREE.Mesh(torusGeo(1.04, 0.036, 10, 32), steelMat);
      turretRing.rotation.x = Math.PI / 2;
      turretRing.position.y = -0.72;
      turretInterior.add(turretRing);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const tooth = new THREE.Mesh(boxGeo(0.038, 0.028, 0.042), steelMat);
        tooth.position.set(Math.cos(a) * 0.99, -0.72, Math.sin(a) * 0.99);
        tooth.rotation.y = -a;
        turretInterior.add(tooth);
      }

      const basketFloor = new THREE.Mesh(cylGeo(0.96, 0.96, 0.04, 24), interiorGrayMat);
      basketFloor.position.y = -1.46;
      turretInterior.add(basketFloor);
      for (let i = -2; i <= 2; i++) {
        const strip = new THREE.Mesh(boxGeo(1.26, 0.012, 0.055), steelMat);
        strip.position.set(0, -1.436, i * 0.26);
        turretInterior.add(strip);
      }
      const basketRim = new THREE.Mesh(torusGeo(0.95, 0.02, 8, 28), steelMat);
      basketRim.rotation.x = Math.PI / 2;
      basketRim.position.y = -0.86;
      turretInterior.add(basketRim);

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const bar = new THREE.Mesh(cylGeo(0.015, 0.015, 0.75, 8), steelMat);
        bar.position.set(Math.cos(a) * 0.95, -1.09, Math.sin(a) * 0.95);
        turretInterior.add(bar);
      }

      const panzerBreech = buildDetailedBreech(true);
      panzerBreech.position.set(0, -0.2, 0.54);
      panzerRecoilGroup.add(panzerBreech);

      const mg34Body = new THREE.Mesh(boxGeo(0.09, 0.11, 0.52), steelMat);
      mg34Body.position.set(0.26, -0.2, 0.56);
      panzerRecoilGroup.add(mg34Body);
      const mg34Jacket = new THREE.Mesh(cylGeo(0.026, 0.026, 0.3, 10), interiorGrayMat);
      mg34Jacket.rotation.x = Math.PI / 2;
      mg34Jacket.position.set(0.26, -0.19, 0.26);
      panzerRecoilGroup.add(mg34Jacket);

      const mgDrum = new THREE.Mesh(cylGeo(0.09, 0.09, 0.08, 10), interiorGrayMat);
      mgDrum.rotation.z = Math.PI / 2;
      mgDrum.position.set(0.34, -0.18, 0.6);
      panzerRecoilGroup.add(mgDrum);

      const bustleBox = new THREE.Mesh(boxGeo(0.72, 0.38, 0.3), interiorGrayMat);
      bustleBox.position.set(0, -0.28, 0.86);
      turretInterior.add(bustleBox);
      const fu5DialMat = stdMat(0x6ee7b7, 0.3, 0, THREE.FrontSide, 0x059669, 0.72);
      [-0.16, 0.16].forEach((rx) => {
        const dial = new THREE.Mesh(cylGeo(0.038, 0.038, 0.015, 14), fu5DialMat);
        dial.rotation.x = Math.PI / 2;
        dial.position.set(rx, -0.22, 0.705);
        turretInterior.add(dial);
        const knob = new THREE.Mesh(cylGeo(0.018, 0.018, 0.024, 10), rubberMat);
        knob.rotation.x = Math.PI / 2;
        knob.position.set(rx, -0.33, 0.702);
        turretInterior.add(knob);
      });

      for (let i = 0; i < 9; i++) {
        const sh = buildShell75(true);
        sh.position.set(-0.76, -1.44, -0.4 + i * 0.09);
        turretInterior.add(sh);
      }
      for (let i = 0; i < 8; i++) {
        const sh = buildShell75(true);
        sh.position.set(0.76, -1.44, -0.35 + i * 0.09);
        turretInterior.add(sh);
      }
      const pzRackBracket = new THREE.Mesh(boxGeo(0.12, 0.04, 0.55), steelMat);
      pzRackBracket.position.set(0.9, -0.82, -0.08);
      turretInterior.add(pzRackBracket);
      const pzRackStrap = new THREE.Mesh(boxGeo(0.13, 0.025, 0.56), interiorGrayMat);
      pzRackStrap.position.set(0.9, -0.62, -0.08);
      turretInterior.add(pzRackStrap);
      for (let i = 0; i < 5; i++) {
        const sh = buildShell75(true);
        sh.position.set(0.9, -0.8, -0.28 + i * 0.1);
        turretInterior.add(sh);
      }

      const gunner = buildCrewMember(0x363d38, 0x1e2120, 0x191b1c);
      gunner.position.set(-0.28, -0.9, -0.42);
      turretInterior.add(gunner);

      const traverseWheel = new THREE.Mesh(torusGeo(0.085, 0.013, 8, 16), steelMat);
      traverseWheel.position.set(-0.22, -0.58, -0.7);
      turretInterior.add(traverseWheel);
      const travSpoke = new THREE.Mesh(boxGeo(0.16, 0.014, 0.014), steelMat);
      travSpoke.position.set(-0.22, -0.58, -0.7);
      turretInterior.add(travSpoke);
      const travCrank = new THREE.Mesh(cylGeo(0.012, 0.012, 0.045, 8), rubberMat);
      travCrank.rotation.x = Math.PI / 2;
      travCrank.position.set(-0.15, -0.58, -0.67);
      turretInterior.add(travCrank);

      const tzfSight = new THREE.Mesh(cylGeo(0.032, 0.038, 0.28, 10), steelMat);
      tzfSight.rotation.x = Math.PI / 2;
      tzfSight.position.set(-0.24, -0.22, 0.54);
      panzerGunPivot.add(tzfSight);
      const tzfPad = new THREE.Mesh(cylGeo(0.042, 0.046, 0.055, 10), rubberMat);
      tzfPad.rotation.x = Math.PI / 2;
      tzfPad.position.set(-0.24, -0.22, 0.69);
      panzerGunPivot.add(tzfPad);
      const azDial = new THREE.Mesh(cylGeo(0.04, 0.04, 0.018, 12), fu5DialMat);
      azDial.rotation.x = Math.PI / 2;
      azDial.position.set(-0.34, -0.46, -0.76);
      turretInterior.add(azDial);

      const loader = buildCrewMember(0x363d38, 0x1e2120, 0x191b1c);
      loader.position.set(0.38, -1.0, -0.22);
      loader.rotation.y = 0.65;
      turretInterior.add(loader);

      // Enriched Panzer IV interior details: side vision port shutters, fuse panel, intercom, fire extinguisher & dome lamp
      for (const sideSign of [-1, 1]) {
        const portFrame = new THREE.Mesh(boxGeo(0.05, 0.14, 0.28), steelMat);
        portFrame.position.set(sideSign * 1.03, -0.32, -0.22);
        turretInterior.add(portFrame);
        const portGlass = new THREE.Mesh(boxGeo(0.025, 0.055, 0.2), glassMat);
        portGlass.position.set(sideSign * 1.045, -0.32, -0.22);
        turretInterior.add(portGlass);
        const flapHandle = new THREE.Mesh(boxGeo(0.04, 0.02, 0.14), interiorGrayMat);
        flapHandle.position.set(sideSign * 0.99, -0.24, -0.22);
        turretInterior.add(flapHandle);
      }
      const pzFuseBox = new THREE.Mesh(boxGeo(0.18, 0.22, 0.07), steelMat);
      pzFuseBox.position.set(-0.62, -0.3, 0.72);
      pzFuseBox.rotation.y = 0.45;
      turretInterior.add(pzFuseBox);
      const pzExt = buildFireExtinguisher();
      pzExt.position.set(-0.88, -0.48, 0.28);
      turretInterior.add(pzExt);
      const pzIntercom = buildIntercomBox();
      pzIntercom.position.set(0.84, -0.24, 0.34);
      pzIntercom.rotation.y = -Math.PI * 0.62;
      turretInterior.add(pzIntercom);
      const pzDome = buildDomeLight();
      pzDome.position.set(0.0, -0.045, -0.26);
      turretInterior.add(pzDome);

      const numSlits = 5;
      const radius = 0.45;
      const slitY = 0.01;
      const slitH = 0.068;

      for (let i = 0; i < numSlits; i++) {
        const angle = (i / numSlits) * Math.PI * 2;
        const wallAngle = angle + Math.PI / numSlits;

        const armorWall = new THREE.Mesh(boxGeo(0.32, 0.24, 0.085), interiorGrayMat);
        armorWall.position.set(Math.sin(wallAngle) * radius, 0.0, -Math.cos(wallAngle) * radius);
        armorWall.rotation.y = -wallAngle;
        group.add(armorWall);

        const outerWall = new THREE.Mesh(boxGeo(0.34, 0.25, 0.03), dunkelgelbMat);
        outerWall.position.set(Math.sin(wallAngle) * (radius + 0.045), 0.0, -Math.cos(wallAngle) * (radius + 0.045));
        outerWall.rotation.y = -wallAngle;
        group.add(outerWall);

        const glassBlock = new THREE.Mesh(boxGeo(0.21, slitH, 0.045), glassMat);
        glassBlock.position.set(Math.sin(angle) * radius, slitY, -Math.cos(angle) * radius);
        glassBlock.rotation.y = -angle;
        group.add(glassBlock);

        const upperArmor = new THREE.Mesh(boxGeo(0.26, 0.085, 0.085), interiorGrayMat);
        upperArmor.position.set(Math.sin(angle) * radius, slitY + slitH / 2 + 0.042, -Math.cos(angle) * radius);
        upperArmor.rotation.y = -angle;
        group.add(upperArmor);

        const lowerArmor = new THREE.Mesh(boxGeo(0.26, 0.085, 0.085), interiorGrayMat);
        lowerArmor.position.set(Math.sin(angle) * radius, slitY - slitH / 2 - 0.042, -Math.cos(angle) * radius);
        lowerArmor.rotation.y = -angle;
        group.add(lowerArmor);

        [-0.095, 0.095].forEach((offset) => {
          const clamp = new THREE.Mesh(boxGeo(0.022, slitH + 0.03, 0.095), steelMat);
          clamp.position.set(
            Math.sin(angle) * radius + Math.cos(angle) * offset,
            slitY,
            -Math.cos(angle) * radius + Math.sin(angle) * offset
          );
          clamp.rotation.y = -angle;
          group.add(clamp);
        });
      }

      const topRing = new THREE.Mesh(torusGeo(0.44, 0.038, 12, 28), rubberMat);
      topRing.rotation.x = Math.PI / 2;
      topRing.position.y = 0.11;
      group.add(topRing);

      panzerHatchPivot = new THREE.Group();
      panzerHatchPivot.position.set(-0.44, 0.13, 0);

      const domeOuter = new THREE.Mesh(cylGeo(0.38, 0.46, 0.06, 24), dunkelgelbMat);
      domeOuter.position.set(0.44, 0.03, 0);
      panzerHatchPivot.add(domeOuter);

      const domeInner = new THREE.Mesh(cylGeo(0.42, 0.42, 0.015, 24), interiorGrayMat);
      domeInner.position.set(0.44, 0.0, 0);
      panzerHatchPivot.add(domeInner);

      const lockBar = new THREE.Mesh(boxGeo(0.36, 0.02, 0.025), steelMat);
      lockBar.position.set(0.58, -0.015, 0);
      panzerHatchPivot.add(lockBar);

      const lockKnob = new THREE.Mesh(sphereGeo(0.025, 10, 10), steelMat);
      lockKnob.position.set(0.75, -0.025, 0);
      panzerHatchPivot.add(lockKnob);

      group.add(panzerHatchPivot);
      return group;
    }

    function buildHellcatCupola(): THREE.Group {
      const group = new THREE.Group();
      const oliveMat = stdMat(0x525b2e, 0.78, 0.06);
      const oliveDarkMat = stdMat(0x454c27, 0.76, 0.1);
      const rimMat = stdMat(0x868478, 0.78, 0.08, THREE.DoubleSide);
      const darkMetalMat = stdMat(0x1e201b, 0.5, 0.74);
      const steelMat = stdMat(0x161816, 0.38, 0.85);
      const brassMat = stdMat(0xb5943b, 0.35, 0.82);
      const padMat = stdMat(0x1a1410, 0.92);

      // Open-top M18 Hellcat turret fighting compartment: lowered camera (-0.14 offset puts rim just above seated eye!)
      const turret = new THREE.Group();
      turret.position.set(0.25, -0.14, -0.35);
      group.add(turret);

      // Sloped angled turret armor cheeks + side walls + padded top coaming (open on top)
      const leftWall = new THREE.Mesh(boxGeo(0.08, 0.66, 1.52), rimMat);
      leftWall.position.set(-0.62, -0.14, 0.02);
      leftWall.rotation.z = 0.14;
      turret.add(leftWall);
      const leftExt = new THREE.Mesh(boxGeo(0.04, 0.68, 1.54), oliveMat);
      leftExt.position.set(-0.66, -0.14, 0.02);
      leftExt.rotation.z = 0.14;
      turret.add(leftExt);

      const rightWall = new THREE.Mesh(boxGeo(0.08, 0.66, 1.52), rimMat);
      rightWall.position.set(0.62, -0.14, 0.02);
      rightWall.rotation.z = -0.14;
      turret.add(rightWall);
      const rightExt = new THREE.Mesh(boxGeo(0.04, 0.68, 1.54), oliveMat);
      rightExt.position.set(0.66, -0.14, 0.02);
      rightExt.rotation.z = -0.14;
      turret.add(rightExt);

      // Structural interior armor ribs on side walls
      for (const rz of [-0.45, 0.05, 0.45]) {
        const lRib = new THREE.Mesh(boxGeo(0.03, 0.56, 0.035), oliveDarkMat);
        lRib.position.set(-0.56, -0.16, rz);
        lRib.rotation.z = 0.14;
        turret.add(lRib);
        const rRib = new THREE.Mesh(boxGeo(0.03, 0.56, 0.035), oliveDarkMat);
        rRib.position.set(0.56, -0.16, rz);
        rRib.rotation.z = -0.14;
        turret.add(rRib);
      }

      // Top rim rails & padded leather coaming visible around commander
      const leftRimRail = new THREE.Mesh(boxGeo(0.11, 0.055, 1.54), oliveMat);
      leftRimRail.position.set(-0.58, 0.19, 0.02);
      turret.add(leftRimRail);
      const rightRimRail = new THREE.Mesh(boxGeo(0.11, 0.055, 1.54), oliveMat);
      rightRimRail.position.set(0.58, 0.19, 0.02);
      turret.add(rightRimRail);
      const leftPad = new THREE.Mesh(boxGeo(0.06, 0.035, 0.9), padMat);
      leftPad.position.set(-0.54, 0.21, 0.12);
      turret.add(leftPad);

      // Front sloped turret cheeks flanking the 76mm gun slot
      const frontLeft = new THREE.Mesh(boxGeo(0.46, 0.58, 0.12), oliveMat);
      frontLeft.position.set(-0.42, -0.11, -0.78);
      frontLeft.rotation.y = 0.42;
      turret.add(frontLeft);
      const frontLeftInner = new THREE.Mesh(boxGeo(0.44, 0.54, 0.04), rimMat);
      frontLeftInner.position.set(-0.4, -0.11, -0.73);
      frontLeftInner.rotation.y = 0.42;
      turret.add(frontLeftInner);
      const frontRight = new THREE.Mesh(boxGeo(0.46, 0.58, 0.12), oliveMat);
      frontRight.position.set(0.42, -0.11, -0.78);
      frontRight.rotation.y = -0.42;
      turret.add(frontRight);
      const frontRightInner = new THREE.Mesh(boxGeo(0.44, 0.54, 0.04), rimMat);
      frontRightInner.position.set(0.4, -0.11, -0.73);
      frontRightInner.rotation.y = -0.42;
      turret.add(frontRightInner);

      // Curved front-rim coaming & pintle trolley ring
      const trolleyArc = new THREE.Mesh(torusGeo(0.61, 0.018, 8, 28, Math.PI * 1.45), steelMat);
      trolleyArc.rotation.x = Math.PI / 2;
      trolleyArc.rotation.z = -Math.PI * 0.22;
      trolleyArc.position.set(0, 0.21, 0.05);
      turret.add(trolleyArc);

      // Rear bustle counterweight with open-top lip & stowage roll
      const rearBustle = new THREE.Mesh(boxGeo(1.18, 0.58, 0.48), oliveMat);
      rearBustle.position.set(0, -0.1, 0.9);
      turret.add(rearBustle);
      const rearRim = new THREE.Mesh(boxGeo(1.2, 0.055, 0.5), oliveDarkMat);
      rearRim.position.set(0, 0.19, 0.9);
      turret.add(rearRim);
      const canvasRoll = new THREE.Mesh(cylGeo(0.1, 0.1, 0.88, 12), stdMat(0x5e553b, 0.9));
      canvasRoll.rotation.z = Math.PI / 2;
      canvasRoll.position.set(0, 0.24, 1.06);
      turret.add(canvasRoll);

      // Turret ring & gear teeth at bottom of wall
      const ringGear = new THREE.Mesh(torusGeo(0.64, 0.032, 10, 28), steelMat);
      ringGear.rotation.x = Math.PI / 2;
      ringGear.position.set(0, -0.48, 0.0);
      turret.add(ringGear);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const tooth = new THREE.Mesh(boxGeo(0.025, 0.035, 0.04), darkMetalMat);
        tooth.position.set(Math.cos(a) * 0.62, -0.48, Math.sin(a) * 0.62);
        tooth.rotation.y = -a;
        turret.add(tooth);
      }

      // Basket floor, forward hull deck & driver compartment visible forward below turret
      const floor = new THREE.Mesh(cylGeo(0.66, 0.66, 0.04, 20), stdMat(0x3a3c36, 0.85, 0.35));
      floor.position.set(0, -1.04, 0.05);
      turret.add(floor);
      for (let gi = -2; gi <= 2; gi++) {
        const tread = new THREE.Mesh(boxGeo(0.95, 0.012, 0.04), darkMetalMat);
        tread.position.set(0, -1.015, gi * 0.18);
        turret.add(tread);
      }
      const fwdHullDeck = new THREE.Mesh(boxGeo(1.75, 0.06, 1.3), oliveMat);
      fwdHullDeck.position.set(0, -0.54, -1.42);
      turret.add(fwdHullDeck);
      for (const hx of [-0.46, 0.46]) {
        const hullHatch = new THREE.Mesh(boxGeo(0.42, 0.04, 0.38), oliveDarkMat);
        hullHatch.position.set(hx, -0.5, -1.38);
        turret.add(hullHatch);
      }
      // Driver dashboard gauges & twin steering levers visible in lower forward bay
      const m18Dash = new THREE.Mesh(boxGeo(0.54, 0.18, 0.08), darkMetalMat);
      m18Dash.position.set(-0.24, -0.78, -0.86);
      turret.add(m18Dash);
      for (const gx of [-0.36, -0.24, -0.12]) {
        const dGauge = new THREE.Mesh(
          cylGeo(0.026, 0.026, 0.012, 10),
          stdMat(0x1f2d24, 0.3, 0, THREE.FrontSide, gx < -0.2 ? 0x22c55e : 0xf59e0b, 0.65)
        );
        dGauge.rotation.x = Math.PI / 2;
        dGauge.position.set(gx, -0.76, -0.815);
        turret.add(dGauge);
      }
      for (const lx of [-0.34, -0.14]) {
        const steer = new THREE.Mesh(cylGeo(0.011, 0.013, 0.38, 6), steelMat);
        steer.position.set(lx, -0.92, -0.68);
        steer.rotation.x = -0.22;
        turret.add(steer);
      }
      // First-aid canvas kit, fire extinguisher & intercom box on turret interior cheeks
      const firstAid = new THREE.Mesh(boxGeo(0.08, 0.16, 0.2), stdMat(0x7c7250, 0.9));
      firstAid.position.set(0.55, -0.14, 0.48);
      turret.add(firstAid);
      const m18Ext = buildFireExtinguisher();
      m18Ext.position.set(-0.54, -0.34, 0.56);
      turret.add(m18Ext);
      const m18Intercom = buildIntercomBox();
      m18Intercom.position.set(0.52, 0.02, -0.22);
      m18Intercom.rotation.y = -Math.PI / 2;
      turret.add(m18Intercom);

      // 76mm ready-rack shells clipped in basket & rear rack
      for (let i = 0; i < 6; i++) {
        const sh = buildShell75(false);
        sh.scale.set(1.04, 1.14, 1.04);
        sh.position.set(-0.46 + i * 0.088, -1.02, 0.44);
        turret.add(sh);
      }
      for (let i = 0; i < 4; i++) {
        const sh = buildShell75(false);
        sh.scale.set(1.04, 1.12, 1.04);
        sh.rotation.x = Math.PI / 2;
        sh.position.set(-0.46, -0.18 - i * 0.075, 0.24);
        turret.add(sh);
      }

      // SCR-610 Radio in rear bustle + illuminated dial + whip antenna mount
      const radioBox = new THREE.Mesh(boxGeo(0.56, 0.3, 0.24), darkMetalMat);
      radioBox.position.set(0.06, -0.06, 0.66);
      turret.add(radioBox);
      const dial = new THREE.Mesh(
        cylGeo(0.034, 0.034, 0.015, 12),
        stdMat(0xffb347, 0.3, 0, THREE.FrontSide, 0xd97706, 0.75)
      );
      dial.rotation.x = Math.PI / 2;
      dial.position.set(-0.06, -0.01, 0.535);
      turret.add(dial);
      const radioKnob = new THREE.Mesh(cylGeo(0.016, 0.016, 0.025, 8), steelMat);
      radioKnob.rotation.x = Math.PI / 2;
      radioKnob.position.set(0.12, -0.04, 0.535);
      turret.add(radioKnob);
      const antSpring = new THREE.Mesh(cylGeo(0.024, 0.032, 0.14, 8), steelMat);
      antSpring.position.set(-0.48, 0.26, 0.78);
      turret.add(antSpring);
      const whipAnt = new THREE.Mesh(cylGeo(0.004, 0.008, 1.25, 6), steelMat);
      whipAnt.position.set(-0.48, 0.9, 0.78);
      whipAnt.rotation.x = 0.08;
      turret.add(whipAnt);

      // 76mm M1A2 gun pivot + recoil group + slotted double-baffle muzzle brake
      hellcatGunPivot = new THREE.Group();
      hellcatGunPivot.position.set(0, -0.02, -0.84);
      turret.add(hellcatGunPivot);

      const mantlet = new THREE.Mesh(boxGeo(0.66, 0.28, 0.24), oliveDarkMat);
      mantlet.position.set(0, 0, -0.08);
      hellcatGunPivot.add(mantlet);
      const rotorShield = new THREE.Mesh(cylGeo(0.14, 0.14, 0.64, 14), oliveMat);
      rotorShield.rotation.z = Math.PI / 2;
      rotorShield.position.set(0, 0, -0.02);
      hellcatGunPivot.add(rotorShield);

      hellcatRecoilGroup = new THREE.Group();
      hellcatGunPivot.add(hellcatRecoilGroup);

      const barrel = new THREE.Mesh(cylGeo(0.06, 0.075, 2.52, 12), oliveMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0, -1.36);
      hellcatRecoilGroup.add(barrel);

      // Double-baffle slotted M1A2 muzzle brake
      const brakeRear = new THREE.Mesh(cylGeo(0.092, 0.092, 0.07, 12), darkMetalMat);
      brakeRear.rotation.x = Math.PI / 2;
      brakeRear.position.set(0, 0, -2.62);
      hellcatRecoilGroup.add(brakeRear);
      const brakeMid = new THREE.Mesh(cylGeo(0.098, 0.098, 0.06, 12), darkMetalMat);
      brakeMid.rotation.x = Math.PI / 2;
      brakeMid.position.set(0, 0, -2.72);
      hellcatRecoilGroup.add(brakeMid);
      const brakeFront = new THREE.Mesh(cylGeo(0.098, 0.092, 0.07, 12), darkMetalMat);
      brakeFront.rotation.x = Math.PI / 2;
      brakeFront.position.set(0, 0, -2.82);
      hellcatRecoilGroup.add(brakeFront);
      const brakeCore = new THREE.Mesh(cylGeo(0.065, 0.065, 0.26, 10), steelMat);
      brakeCore.rotation.x = Math.PI / 2;
      brakeCore.position.set(0, 0, -2.72);
      hellcatRecoilGroup.add(brakeCore);

      const breech76 = buildDetailedBreech(false);
      breech76.position.set(0, -0.1, 0.5);
      hellcatRecoilGroup.add(breech76);

      // Curved shell guard & recoil cylinders flanking breech
      const guardL = new THREE.Mesh(boxGeo(0.025, 0.24, 0.42), steelMat);
      guardL.position.set(-0.16, -0.12, 0.58);
      hellcatGunPivot.add(guardL);
      const guardR = new THREE.Mesh(boxGeo(0.025, 0.24, 0.42), steelMat);
      guardR.position.set(0.16, -0.12, 0.58);
      hellcatGunPivot.add(guardR);

      // M70F sight, brow pad & traverse/elevation handwheels
      const sightTube = new THREE.Mesh(cylGeo(0.032, 0.036, 0.28, 10), darkMetalMat);
      sightTube.rotation.x = Math.PI / 2;
      sightTube.position.set(0.24, -0.1, 0.52);
      hellcatGunPivot.add(sightTube);
      const browPad = new THREE.Mesh(cylGeo(0.04, 0.045, 0.05, 10), padMat);
      browPad.rotation.x = Math.PI / 2;
      browPad.position.set(0.24, -0.1, 0.67);
      hellcatGunPivot.add(browPad);

      const travWheel = new THREE.Mesh(torusGeo(0.075, 0.012, 8, 18), brassMat);
      travWheel.position.set(0.29, -0.26, 0.46);
      hellcatGunPivot.add(travWheel);
      const elevWheel = new THREE.Mesh(torusGeo(0.068, 0.012, 8, 18), steelMat);
      elevWheel.rotation.y = Math.PI / 2;
      elevWheel.position.set(0.18, -0.24, 0.34);
      hellcatGunPivot.add(elevWheel);

      // Azimuth compass dial
      const azDial = new THREE.Mesh(
        cylGeo(0.04, 0.04, 0.014, 14),
        stdMat(0x283529, 0.3, 0, THREE.FrontSide, 0x22c55e, 0.5)
      );
      azDial.rotation.x = Math.PI / 2;
      azDial.position.set(0.24, 0.02, 0.36);
      hellcatGunPivot.add(azDial);

      // Gunner & Loader crew
      const gunner = buildCrewMember(0x5c533c, 0x26241a, 0x211a14);
      gunner.position.set(0.25, -0.74, -0.25);
      turret.add(gunner);

      const loader = buildCrewMember(0x5c533c, 0x26241a, 0x211a14);
      loader.position.set(-0.34, -0.76, -0.05);
      loader.rotation.y = -0.6;
      turret.add(loader);

      // Functional Pintle-Mounted M2 Browning .50 cal on front-right turret ring rail (clearly visible & animated!)
      hellcatHatchPivot = new THREE.Group();
      hellcatHatchPivot.position.set(0.32, 0.21, -0.04);
      turret.add(hellcatHatchPivot);

      const pintlePost = new THREE.Mesh(cylGeo(0.026, 0.032, 0.16, 10), steelMat);
      pintlePost.position.set(0, 0.08, 0);
      hellcatHatchPivot.add(pintlePost);

      hellcatM2YawPivot = new THREE.Group();
      hellcatM2YawPivot.position.set(0, 0.16, 0);
      hellcatHatchPivot.add(hellcatM2YawPivot);

      const cradleU = new THREE.Mesh(boxGeo(0.13, 0.06, 0.08), darkMetalMat);
      cradleU.position.set(0, 0.02, 0);
      hellcatM2YawPivot.add(cradleU);

      hellcatM2PitchPivot = new THREE.Group();
      hellcatM2PitchPivot.position.set(0, 0.07, 0);
      hellcatM2YawPivot.add(hellcatM2PitchPivot);

      // Side .50 cal ammo box + brass cartridge belt feed
      const ammoBox = new THREE.Mesh(boxGeo(0.12, 0.14, 0.22), oliveDarkMat);
      ammoBox.position.set(-0.11, -0.01, -0.02);
      hellcatM2PitchPivot.add(ammoBox);
      const ammoBelt = new THREE.Mesh(boxGeo(0.08, 0.02, 0.06), brassMat);
      ammoBelt.position.set(-0.06, 0.04, -0.02);
      hellcatM2PitchPivot.add(ammoBelt);

      hellcatM2Recoil = new THREE.Group();
      hellcatM2PitchPivot.add(hellcatM2Recoil);

      // Heavy M2 receiver + top cover + spade grips + charging handle
      const m2Body = new THREE.Mesh(boxGeo(0.085, 0.1, 0.44), steelMat);
      m2Body.position.set(0, 0.02, -0.06);
      hellcatM2Recoil.add(m2Body);
      const m2GripL = new THREE.Mesh(boxGeo(0.02, 0.08, 0.03), padMat);
      m2GripL.position.set(-0.04, 0.02, 0.18);
      hellcatM2Recoil.add(m2GripL);
      const m2GripR = new THREE.Mesh(boxGeo(0.02, 0.08, 0.03), padMat);
      m2GripR.position.set(0.04, 0.02, 0.18);
      hellcatM2Recoil.add(m2GripR);
      const m2RearSight = new THREE.Mesh(boxGeo(0.03, 0.05, 0.02), darkMetalMat);
      m2RearSight.position.set(0, 0.09, 0.12);
      hellcatM2Recoil.add(m2RearSight);

      // Perforated barrel cooling jacket + long heavy .50 cal barrel + flash cone
      const m2Shroud = new THREE.Mesh(cylGeo(0.034, 0.038, 0.34, 10), darkMetalMat);
      m2Shroud.rotation.x = Math.PI / 2;
      m2Shroud.position.set(0, 0.028, -0.44);
      hellcatM2Recoil.add(m2Shroud);
      const m2Barrel = new THREE.Mesh(cylGeo(0.018, 0.022, 0.56, 8), steelMat);
      m2Barrel.rotation.x = Math.PI / 2;
      m2Barrel.position.set(0, 0.028, -0.84);
      hellcatM2Recoil.add(m2Barrel);

      let m2FlashMat = matCache.get('m2-flash') as THREE.MeshBasicMaterial | undefined;
      if (!m2FlashMat) {
        m2FlashMat = new THREE.MeshBasicMaterial({
          color: 0xffd26a,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        });
        matCache.set('m2-flash', m2FlashMat);
      }
      hellcatM2Flash = new THREE.Mesh(coneGeo(0.085, 0.24, 8), m2FlashMat);
      hellcatM2Flash.rotation.x = -Math.PI / 2;
      hellcatM2Flash.position.set(0, 0.028, -1.2);
      hellcatM2Flash.visible = false;
      hellcatM2Recoil.add(hellcatM2Flash);

      return group;
    }

    function buildStugCupola(): THREE.Group {
      const group = new THREE.Group();
      const dunkelgelbMat = stdMat(0xab9558, 0.78, 0.06);
      const dunkelgelbDarkMat = stdMat(0x94804a, 0.76, 0.1);
      const interiorCreamMat = stdMat(0x767468, 0.78, 0.12);
      const interiorGrayMat = stdMat(0x2d3033, 0.68, 0.4);
      const steelMat = stdMat(0x16181a, 0.45, 0.8);
      const brassMat = stdMat(0xa68634, 0.38, 0.8);
      const padMat = stdMat(0x1a1410, 0.92);
      const rubberMat = stdMat(0x121212, 0.92);
      const glassMat = createArmoredGlassMaterial();

      // Commander cupola (camera centered at (0,0,0), corresponding to (-0.55, 2.02, -0.34) on hull)
      const baseCyl = new THREE.Mesh(cylGeo(0.42, 0.5, 0.18, 18, 1, true), stdMat(0x282a2c, 0.68, 0.4, THREE.BackSide));
      baseCyl.position.y = -0.15;
      group.add(baseCyl);
      const outerCupola = new THREE.Mesh(cylGeo(0.45, 0.53, 0.18, 18, 1, true), dunkelgelbMat);
      outerCupola.position.y = -0.15;
      group.add(outerCupola);

      // Casemate fighting compartment offset relative to rear-left cupola
      const casemate = new THREE.Group();
      casemate.position.set(0.34, -0.22, -0.55);
      group.add(casemate);

      // Exterior casemate roof with cutout centered at commander cupola (-0.34, 0.55)
      let roofGeo = geoCache.get('stug-roof');
      let ceilGeo = geoCache.get('stug-ceil');
      if (!roofGeo || !ceilGeo) {
        const roofShape = new THREE.Shape();
        roofShape.moveTo(-0.96, -1.06);
        roofShape.lineTo(0.96, -1.06);
        roofShape.lineTo(0.96, 0.65);
        roofShape.lineTo(0.76, 1.32);
        roofShape.lineTo(-0.76, 1.32);
        roofShape.lineTo(-0.96, 0.65);
        roofShape.closePath();
        const cupolaHole = new THREE.Path();
        cupolaHole.absarc(-0.34, -0.55, 0.41, 0, Math.PI * 2, true);
        roofShape.holes.push(cupolaHole);

        roofGeo = new THREE.ExtrudeGeometry(roofShape, {
          depth: 0.05,
          bevelEnabled: true,
          bevelThickness: 0.01,
          bevelSize: 0.012,
          bevelSegments: 1,
          curveSegments: 16,
        });
        roofGeo.rotateX(-Math.PI / 2);
        geoCache.set('stug-roof', roofGeo);

        ceilGeo = new THREE.ShapeGeometry(roofShape, 16);
        ceilGeo.rotateX(-Math.PI / 2);
        geoCache.set('stug-ceil', ceilGeo);
      }

      const roofExt = new THREE.Mesh(roofGeo, dunkelgelbMat);
      roofExt.position.y = -0.02;
      casemate.add(roofExt);

      const roofInt = new THREE.Mesh(ceilGeo, stdMat(0x282a2c, 0.68, 0.4, THREE.BackSide));
      roofInt.position.y = -0.024;
      casemate.add(roofInt);

      // Sloped casemate exterior walls & cream-gray interior walls with structural ribs
      const frontPlate = new THREE.Mesh(boxGeo(1.78, 0.56, 0.14), dunkelgelbMat);
      frontPlate.position.set(0, -0.32, -1.26);
      frontPlate.rotation.x = 0.16;
      casemate.add(frontPlate);
      const frontInner = new THREE.Mesh(boxGeo(1.7, 0.54, 0.04), interiorCreamMat);
      frontInner.position.set(0, -0.32, -1.19);
      frontInner.rotation.x = 0.16;
      casemate.add(frontInner);

      const leftWall = new THREE.Mesh(boxGeo(0.14, 0.64, 2.05), dunkelgelbMat);
      leftWall.position.set(-1.02, -0.34, -0.2);
      leftWall.rotation.z = -0.18;
      casemate.add(leftWall);
      const rightWall = new THREE.Mesh(boxGeo(0.14, 0.64, 2.05), dunkelgelbMat);
      rightWall.position.set(1.02, -0.34, -0.2);
      rightWall.rotation.z = 0.18;
      casemate.add(rightWall);

      const innerLeft = new THREE.Mesh(boxGeo(0.06, 0.64, 2.0), interiorCreamMat);
      innerLeft.position.set(-0.95, -0.34, -0.2);
      innerLeft.rotation.z = -0.18;
      casemate.add(innerLeft);
      const innerRight = new THREE.Mesh(boxGeo(0.06, 0.64, 2.0), interiorCreamMat);
      innerRight.position.set(0.95, -0.34, -0.2);
      innerRight.rotation.z = 0.18;
      casemate.add(innerRight);

      for (const rz of [-0.75, -0.2, 0.35]) {
        const ribL = new THREE.Mesh(boxGeo(0.03, 0.56, 0.04), interiorGrayMat);
        ribL.position.set(-0.9, -0.34, rz);
        ribL.rotation.z = -0.18;
        casemate.add(ribL);
        const ribR = new THREE.Mesh(boxGeo(0.03, 0.56, 0.04), interiorGrayMat);
        ribR.position.set(0.9, -0.34, rz);
        ribR.rotation.z = 0.18;
        casemate.add(ribR);
      }

      // Forward driver visor housing (Fahrersehklappe), illuminated gauge panel & brake tillers
      const driverSlit = new THREE.Mesh(boxGeo(0.32, 0.07, 0.06), glassMat);
      driverSlit.position.set(-0.56, -0.24, -1.16);
      casemate.add(driverSlit);
      const driverDash = new THREE.Mesh(boxGeo(0.44, 0.16, 0.07), interiorGrayMat);
      driverDash.position.set(-0.56, -0.44, -1.15);
      casemate.add(driverDash);
      for (const [dx, col] of [
        [-0.66, 0x38bdf8],
        [-0.56, 0xfbbf24],
        [-0.46, 0x22c55e],
      ] as const) {
        const dashDial = new THREE.Mesh(
          cylGeo(0.028, 0.028, 0.014, 10),
          stdMat(0x283529, 0.3, 0, THREE.FrontSide, col, 0.65)
        );
        dashDial.rotation.x = Math.PI / 2;
        dashDial.position.set(dx, -0.44, -1.11);
        casemate.add(dashDial);
      }
      for (const lx of [-0.66, -0.46]) {
        const lever = new THREE.Mesh(cylGeo(0.012, 0.014, 0.44, 6), steelMat);
        lever.position.set(lx, -0.78, -0.92);
        lever.rotation.x = -0.25;
        casemate.add(lever);
      }
      // StuG III SF 14Z scissor periscope (Scherenfernrohr) arms + intercom + fire extinguisher + map board
      const sfBase = new THREE.Mesh(cylGeo(0.028, 0.032, 0.24, 10), steelMat);
      sfBase.position.set(-0.34, -0.14, 0.22);
      casemate.add(sfBase);
      for (const sgn of [-1, 1]) {
        const sfArm = new THREE.Mesh(cylGeo(0.016, 0.018, 0.22, 8), dunkelgelbDarkMat);
        sfArm.position.set(-0.34 + sgn * 0.06, -0.02, 0.2);
        sfArm.rotation.z = -sgn * 0.42;
        casemate.add(sfArm);
      }
      const stugExt = buildFireExtinguisher();
      stugExt.position.set(0.84, -0.54, 0.38);
      casemate.add(stugExt);
      const stugIntercom = buildIntercomBox();
      stugIntercom.position.set(-0.84, -0.24, 0.24);
      stugIntercom.rotation.y = Math.PI / 2;
      casemate.add(stugIntercom);
      const stugMapBoard = new THREE.Mesh(boxGeo(0.02, 0.24, 0.3), stdMat(0xd9ceb2, 0.88));
      stugMapBoard.position.set(-0.88, -0.46, 0.32);
      casemate.add(stugMapBoard);
      const stugDome = buildDomeLight();
      stugDome.position.set(0.08, -0.045, -0.24);
      casemate.add(stugDome);

      // Fu 5 / FuG 16 radio rack on left casemate wall with glowing amber dials
      const radioRack = new THREE.Mesh(boxGeo(0.24, 0.44, 0.52), interiorGrayMat);
      radioRack.position.set(-0.78, -0.38, -0.22);
      casemate.add(radioRack);
      const fuDial = new THREE.Mesh(
        cylGeo(0.032, 0.032, 0.014, 12),
        stdMat(0xffb347, 0.3, 0, THREE.FrontSide, 0xd97706, 0.72)
      );
      fuDial.rotation.z = Math.PI / 2;
      fuDial.position.set(-0.655, -0.3, -0.14);
      casemate.add(fuDial);

      // Casemate ready-rack 75mm Pzgr 39 shells on right casemate wall
      for (let i = 0; i < 6; i++) {
        const sh = buildShell75(true);
        sh.position.set(0.76, -0.96, -0.62 + i * 0.11);
        casemate.add(sh);
      }

      // Exterior roof upgrades: Sfl.Z.F. 1a roof hood + loader split hatch + detailed Rundumfeuer MG-34
      const sightHood = new THREE.Mesh(boxGeo(0.26, 0.11, 0.34), dunkelgelbDarkMat);
      sightHood.position.set(-0.22, 0.06, -0.62);
      casemate.add(sightHood);
      const mgShield = new THREE.Mesh(boxGeo(0.34, 0.25, 0.045), dunkelgelbDarkMat);
      mgShield.position.set(0.42, 0.16, -0.12);
      mgShield.rotation.x = -0.18;
      casemate.add(mgShield);
      const mgDrum = new THREE.Mesh(cylGeo(0.065, 0.065, 0.055, 10), steelMat);
      mgDrum.rotation.z = Math.PI / 2;
      mgDrum.position.set(0.42, 0.21, -0.02);
      casemate.add(mgDrum);
      const mgBarrel = new THREE.Mesh(cylGeo(0.016, 0.02, 0.56, 8), steelMat);
      mgBarrel.rotation.x = Math.PI / 2;
      mgBarrel.position.set(0.42, 0.19, -0.36);
      casemate.add(mgBarrel);

      const loaderLid = new THREE.Mesh(boxGeo(0.48, 0.04, 0.54), dunkelgelbDarkMat);
      loaderLid.position.set(0.42, 0.04, 0.04);
      casemate.add(loaderLid);

      // Casemate floor
      const floor = new THREE.Mesh(boxGeo(1.85, 0.04, 1.95), interiorGrayMat);
      floor.position.set(0, -1.04, -0.2);
      casemate.add(floor);

      // Traversing 7.5cm StuK 40 L/48 gun + Saukopf mantlet offset slightly right (0.14)
      stugGunPivot = new THREE.Group();
      stugGunPivot.position.set(0.14, -0.26, -1.24);
      casemate.add(stugGunPivot);

      const saukopf = new THREE.Mesh(boxGeo(0.54, 0.3, 0.34), dunkelgelbDarkMat);
      saukopf.position.set(0, 0, -0.12);
      stugGunPivot.add(saukopf);
      const saukopfCone = new THREE.Mesh(cylGeo(0.12, 0.17, 0.4, 12), dunkelgelbDarkMat);
      saukopfCone.rotation.x = Math.PI / 2;
      saukopfCone.position.set(0, 0, -0.28);
      stugGunPivot.add(saukopfCone);

      stugRecoilGroup = new THREE.Group();
      stugGunPivot.add(stugRecoilGroup);

      const barrel = new THREE.Mesh(cylGeo(0.056, 0.072, 2.66, 12), dunkelgelbMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0, -1.52);
      stugRecoilGroup.add(barrel);

      // Slotted double-baffle StuK 40 muzzle brake
      const stugBrakeR = new THREE.Mesh(cylGeo(0.095, 0.095, 0.07, 12), steelMat);
      stugBrakeR.rotation.x = Math.PI / 2;
      stugBrakeR.position.set(0, 0, -2.84);
      stugRecoilGroup.add(stugBrakeR);
      const stugBrakeM = new THREE.Mesh(cylGeo(0.102, 0.102, 0.065, 12), steelMat);
      stugBrakeM.rotation.x = Math.PI / 2;
      stugBrakeM.position.set(0, 0, -2.94);
      stugRecoilGroup.add(stugBrakeM);
      const stugBrakeF = new THREE.Mesh(cylGeo(0.102, 0.094, 0.07, 12), steelMat);
      stugBrakeF.rotation.x = Math.PI / 2;
      stugBrakeF.position.set(0, 0, -3.04);
      stugRecoilGroup.add(stugBrakeF);

      const stugBreech = buildDetailedBreech(true);
      stugBreech.position.set(0, -0.06, 0.62);
      stugRecoilGroup.add(stugBreech);

      // Armored shell deflector cage & recoil guard rails
      const stugGuardL = new THREE.Mesh(boxGeo(0.025, 0.24, 0.44), steelMat);
      stugGuardL.position.set(-0.17, -0.08, 0.68);
      stugGunPivot.add(stugGuardL);
      const stugGuardR = new THREE.Mesh(boxGeo(0.025, 0.24, 0.44), steelMat);
      stugGuardR.position.set(0.17, -0.08, 0.68);
      stugGunPivot.add(stugGuardR);

      // Sfl.Z.F. 1a periscope sight + brow pad + range drum + handwheels
      const sfSight = new THREE.Mesh(cylGeo(0.032, 0.038, 0.3, 10), steelMat);
      sfSight.rotation.x = Math.PI / 2;
      sfSight.position.set(-0.22, -0.06, 0.56);
      stugGunPivot.add(sfSight);
      const sfPad = new THREE.Mesh(cylGeo(0.04, 0.045, 0.05, 10), padMat);
      sfPad.rotation.x = Math.PI / 2;
      sfPad.position.set(-0.22, -0.06, 0.72);
      stugGunPivot.add(sfPad);
      const rangeDrum = new THREE.Mesh(
        cylGeo(0.036, 0.036, 0.02, 12),
        stdMat(0x283529, 0.3, 0, THREE.FrontSide, 0xfbbf24, 0.5)
      );
      rangeDrum.rotation.z = Math.PI / 2;
      rangeDrum.position.set(-0.26, -0.02, 0.44);
      stugGunPivot.add(rangeDrum);
      const travW = new THREE.Mesh(torusGeo(0.072, 0.012, 8, 18), brassMat);
      travW.position.set(-0.26, -0.24, 0.48);
      stugGunPivot.add(travW);

      // Gunner & Loader inside casemate
      const gunner = buildCrewMember(0x363d38, 0x1e2120, 0x191b1c);
      gunner.position.set(-0.22, -0.76, -0.32);
      casemate.add(gunner);

      const loader = buildCrewMember(0x363d38, 0x1e2120, 0x191b1c);
      loader.position.set(0.46, -0.78, -0.04);
      loader.rotation.y = 0.65;
      casemate.add(loader);

      // 6-slit StuG III G cupola ring around commander
      const numSlits = 6;
      const radius = 0.42;
      const slitY = 0.01;
      const slitH = 0.064;
      for (let i = 0; i < numSlits; i++) {
        const angle = (i / numSlits) * Math.PI * 2;
        const wallAngle = angle + Math.PI / numSlits;

        const innerW = new THREE.Mesh(boxGeo(0.24, 0.22, 0.075), interiorGrayMat);
        innerW.position.set(Math.sin(wallAngle) * radius, 0.0, -Math.cos(wallAngle) * radius);
        innerW.rotation.y = -wallAngle;
        group.add(innerW);

        const outerW = new THREE.Mesh(boxGeo(0.26, 0.23, 0.03), dunkelgelbMat);
        outerW.position.set(Math.sin(wallAngle) * (radius + 0.04), 0.0, -Math.cos(wallAngle) * (radius + 0.04));
        outerW.rotation.y = -wallAngle;
        group.add(outerW);

        const glassBlock = new THREE.Mesh(boxGeo(0.18, slitH, 0.04), glassMat);
        glassBlock.position.set(Math.sin(angle) * radius, slitY, -Math.cos(angle) * radius);
        glassBlock.rotation.y = -angle;
        group.add(glassBlock);

        const upArmor = new THREE.Mesh(boxGeo(0.22, 0.08, 0.08), interiorGrayMat);
        upArmor.position.set(Math.sin(angle) * radius, slitY + slitH / 2 + 0.04, -Math.cos(angle) * radius);
        upArmor.rotation.y = -angle;
        group.add(upArmor);

        const loArmor = new THREE.Mesh(boxGeo(0.22, 0.08, 0.08), interiorGrayMat);
        loArmor.position.set(Math.sin(angle) * radius, slitY - slitH / 2 - 0.04, -Math.cos(angle) * radius);
        loArmor.rotation.y = -angle;
        group.add(loArmor);

        [-0.082, 0.082].forEach((offset) => {
          const clamp = new THREE.Mesh(boxGeo(0.02, slitH + 0.026, 0.09), steelMat);
          clamp.position.set(
            Math.sin(angle) * radius + Math.cos(angle) * offset,
            slitY,
            -Math.cos(angle) * radius + Math.sin(angle) * offset
          );
          clamp.rotation.y = -angle;
          group.add(clamp);
        });
      }

      const topRing = new THREE.Mesh(torusGeo(0.41, 0.036, 12, 28), rubberMat);
      topRing.rotation.x = Math.PI / 2;
      topRing.position.y = 0.105;
      group.add(topRing);

      stugHatchPivot = new THREE.Group();
      stugHatchPivot.position.set(-0.41, 0.125, 0);
      const domeOuter = new THREE.Mesh(cylGeo(0.36, 0.43, 0.055, 22), dunkelgelbMat);
      domeOuter.position.set(0.41, 0.028, 0);
      stugHatchPivot.add(domeOuter);
      const domeInner = new THREE.Mesh(cylGeo(0.39, 0.39, 0.014, 22), interiorGrayMat);
      domeInner.position.set(0.41, 0.0, 0);
      stugHatchPivot.add(domeInner);
      const lockBar = new THREE.Mesh(boxGeo(0.32, 0.02, 0.024), steelMat);
      lockBar.position.set(0.55, -0.015, 0);
      stugHatchPivot.add(lockBar);
      group.add(stugHatchPivot);

      return group;
    }

    function addBox(
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      parent: THREE.Object3D
    ): THREE.Mesh {
      const m = new THREE.Mesh(boxGeo(w, h, d), mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    }

    function buildCommander(uniform: number): THREE.Group {
      const g = new THREE.Group();
      const u = stdMat(uniform, 0.85);
      const dark = stdMat(0x1c1a16, 0.8);
      const skin = stdMat(0xc99b76, 0.7);
      addBox(0.4, 0.4, 0.22, u, 0, -0.5, 0.16, g);
      addBox(0.42, 0.07, 0.24, dark, 0, -0.68, 0.16, g);
      [-1, 1].forEach((s) => {
        addBox(0.11, 0.26, 0.12, u, s * 0.25, -0.46, 0.1, g);
        addBox(0.095, 0.095, 0.28, u, s * 0.23, -0.58, -0.07, g);
        addBox(0.085, 0.07, 0.1, skin, s * 0.21, -0.58, -0.25, g);
        addBox(0.15, 0.15, 0.4, u, s * 0.12, -0.78, -0.02, g);
        addBox(0.13, 0.42, 0.13, dark, s * 0.12, -1.03, -0.2, g);
      });
      return g;
    }

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoftwareGl,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    const renderW = isSoftwareGl ? 480 : 960;
    const renderH = isSoftwareGl ? 270 : 540;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(1);
    renderer.setSize(renderW, renderH, false);
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();

    scene.add(new THREE.HemisphereLight(0xd5e0db, 0x66604c, isSoftwareGl ? 1.25 : 1.15));
    const sun = new THREE.DirectionalLight(0xfff4d8, isSoftwareGl ? 1.25 : 1.18);
    sun.position.set(5, 11, 5);
    scene.add(sun);
    const skyFill = new THREE.DirectionalLight(0xd8e4df, isSoftwareGl ? 0.62 : 0.58);
    skyFill.position.set(-3, 8, -9);
    scene.add(skyFill);
    const lamp = new THREE.PointLight(0xffb76b, 1.25, 5.5);
    lamp.position.set(0, -0.45, -0.35);
    scene.add(lamp);
    const rearLamp = new THREE.PointLight(0xffa94d, 0.65, 3.2);
    rearLamp.position.set(0, -0.35, 0.35);
    scene.add(rearLamp);

    const camera = new THREE.PerspectiveCamera(((2 * Math.atan(270 / 400)) * 180) / Math.PI, 960 / 540, 0.05, 20);
    camera.setViewOffset(960, 540, 0, 20, 960, 540);

    function addFactionCrew(
      parent: THREE.Object3D,
      x: number,
      y: number,
      z: number,
      rotY = 0
    ): void {
      const specs: { faction: 'us' | 'ger' | 'ussr'; u: number; g: number; h: number }[] = [
        { faction: 'us', u: 0x5c533c, g: 0x3b3525, h: 0x454a36 },
        { faction: 'ger', u: 0x22252a, g: 0x16181a, h: 0x1a1c1f },
        { faction: 'ussr', u: 0x6b6344, g: 0x3a3626, h: 0x191b1a },
      ];
      for (const sp of specs) {
        const crew = buildCrewMember(sp.u, sp.g, sp.h);
        crew.position.set(x, y, z);
        crew.rotation.y = rotY;
        parent.add(crew);
        stationCrewGroups.push({ faction: sp.faction, group: crew });
      }
    }

    function buildTigerCupola(): THREE.Group {
      const g = new THREE.Group();
      const ivory = stdMat(0xd1cab5, 0.74, 0.1, THREE.DoubleSide);
      const dunkelgelb = stdMat(0xb09b60, 0.78, 0.08, THREE.DoubleSide);
      const dunkDark = stdMat(0x8c7a48, 0.8, 0.12, THREE.DoubleSide);
      const interiorGray = stdMat(0x2c3032, 0.65, 0.45);
      const steel = stdMat(0x1b1e20, 0.44, 0.78);
      const brass = stdMat(0xb8963c, 0.35, 0.76);
      const leather = stdMat(0x281e17, 0.88, 0.04);
      const glassMat = createArmoredGlassMaterial();

      // Thick 5-slit Tiger H1 drum cupola ring with armored glass vision blocks & steel clamps
      const R = 0.44;
      const nSlits = 5;
      const slitY = 0.025;
      const slitH = 0.072;
      for (let i = 0; i < nSlits; i++) {
        const a = (i / nSlits) * Math.PI * 2;
        const wa = a + Math.PI / nSlits;

        const postIn = new THREE.Mesh(boxGeo(0.2, 0.28, 0.085), interiorGray);
        postIn.position.set(Math.sin(wa) * R, 0.02, -Math.cos(wa) * R);
        postIn.rotation.y = -wa;
        g.add(postIn);

        const postOut = new THREE.Mesh(boxGeo(0.22, 0.29, 0.035), dunkelgelb);
        postOut.position.set(Math.sin(wa) * (R + 0.045), 0.02, -Math.cos(wa) * (R + 0.045));
        postOut.rotation.y = -wa;
        g.add(postOut);

        const glassBlock = new THREE.Mesh(boxGeo(0.22, slitH, 0.04), glassMat);
        glassBlock.position.set(Math.sin(a) * R, slitY, -Math.cos(a) * R);
        glassBlock.rotation.y = -a;
        g.add(glassBlock);

        const brow = new THREE.Mesh(boxGeo(0.38, 0.085, 0.095), interiorGray);
        brow.position.set(Math.sin(a) * R, slitY + slitH / 2 + 0.044, -Math.cos(a) * R);
        brow.rotation.y = -a;
        g.add(brow);
        const browOut = new THREE.Mesh(boxGeo(0.4, 0.088, 0.03), dunkelgelb);
        browOut.position.set(Math.sin(a) * (R + 0.045), slitY + slitH / 2 + 0.044, -Math.cos(a) * (R + 0.045));
        browOut.rotation.y = -a;
        g.add(browOut);

        const sill = new THREE.Mesh(boxGeo(0.38, 0.085, 0.095), ivory);
        sill.position.set(Math.sin(a) * R, slitY - slitH / 2 - 0.044, -Math.cos(a) * R);
        sill.rotation.y = -a;
        g.add(sill);

        [-0.1, 0.1].forEach((off) => {
          const clamp = new THREE.Mesh(boxGeo(0.022, slitH + 0.03, 0.095), steel);
          clamp.position.set(
            Math.sin(a) * R + Math.cos(a) * off,
            slitY,
            -Math.cos(a) * R + Math.sin(a) * off
          );
          clamp.rotation.y = -a;
          g.add(clamp);
        });
      }

      // Leather crash pad & outer armored cupola skirt
      const pad = new THREE.Mesh(torusGeo(0.42, 0.038, 10, 24), leather);
      pad.rotation.x = Math.PI / 2;
      pad.position.set(0, -0.145, 0);
      g.add(pad);
      const cupolaBaseOut = new THREE.Mesh(cylGeo(0.49, 0.52, 0.16, 20, 1, true), dunkelgelb);
      cupolaBaseOut.position.set(0, -0.15, 0);
      g.add(cupolaBaseOut);

      // Extruded Tiger H1 horseshoe turret roof with cupola cutout so exterior roof & barrel are clearly visible
      const turret = new THREE.Group();
      turret.position.set(0.28, -0.22, -0.22);
      g.add(turret);

      let roofGeo = geoCache.get('tiger-roof');
      let ceilGeo = geoCache.get('tiger-ceil');
      if (!roofGeo || !ceilGeo) {
        const roofShape = new THREE.Shape();
        roofShape.moveTo(-0.88, -1.05);
        roofShape.lineTo(0.88, -1.05);
        roofShape.lineTo(1.04, -0.25);
        roofShape.lineTo(0.92, 0.92);
        roofShape.lineTo(0.42, 1.18);
        roofShape.lineTo(-0.42, 1.18);
        roofShape.lineTo(-0.92, 0.92);
        roofShape.lineTo(-1.04, -0.25);
        roofShape.closePath();
        const hole = new THREE.Path();
        hole.absarc(-0.28, -0.22, 0.43, 0, Math.PI * 2, true);
        roofShape.holes.push(hole);

        roofGeo = new THREE.ExtrudeGeometry(roofShape, {
          depth: 0.055,
          bevelEnabled: true,
          bevelThickness: 0.01,
          bevelSize: 0.012,
          bevelSegments: 1,
          curveSegments: 18,
        });
        roofGeo.rotateX(-Math.PI / 2);
        geoCache.set('tiger-roof', roofGeo);

        ceilGeo = new THREE.ShapeGeometry(roofShape, 18);
        ceilGeo.rotateX(-Math.PI / 2);
        geoCache.set('tiger-ceil', ceilGeo);
      }
      const roofExt = new THREE.Mesh(roofGeo, dunkelgelb);
      roofExt.position.y = -0.02;
      turret.add(roofExt);
      const roofInt = new THREE.Mesh(ceilGeo, ivory);
      roofInt.position.y = -0.025;
      turret.add(roofInt);

      // Exterior roof details: loader hatch, center ventilator fan, forward roof slope & periscope hood
      const loaderHatch = new THREE.Mesh(cylGeo(0.28, 0.3, 0.05, 16), dunkDark);
      loaderHatch.position.set(0.36, 0.06, -0.15);
      turret.add(loaderHatch);
      const ventDome = new THREE.Mesh(cylGeo(0.14, 0.17, 0.08, 12), dunkDark);
      ventDome.position.set(0, 0.07, -0.58);
      turret.add(ventDome);
      const rommelBox = new THREE.Mesh(boxGeo(1.12, 0.34, 0.34), dunkDark);
      rommelBox.position.set(0, -0.1, 1.24);
      turret.add(rommelBox);

      // Heavy horseshoe turret wall + structural ribs + toothed turret traverse ring + floor
      const turretWall = new THREE.Mesh(cylGeo(1.06, 1.09, 1.04, 24, 1, true), ivory);
      turretWall.position.set(0, -0.54, 0);
      turret.add(turretWall);
      const traverseRing = new THREE.Mesh(torusGeo(1.03, 0.042, 8, 28), steel);
      traverseRing.rotation.x = Math.PI / 2;
      traverseRing.position.set(0, -0.96, 0);
      turret.add(traverseRing);
      const turretFloor = new THREE.Mesh(cylGeo(1.02, 1.02, 0.04, 20), interiorGray);
      turretFloor.position.set(0, -1.04, 0);
      turret.add(turretFloor);

      for (let r = 0; r < 6; r++) {
        const ra = (r / 6) * Math.PI * 2 + 0.35;
        const rib = new THREE.Mesh(boxGeo(0.04, 0.96, 0.05), interiorGray);
        rib.position.set(Math.sin(ra) * 1.02, -0.54, -Math.cos(ra) * 1.02);
        rib.rotation.y = -ra;
        turret.add(rib);
      }

      // Interior equipment: dome light, intercom box, Fu 5 glowing radio, fire extinguisher, map board
      const dome = buildDomeLight();
      dome.position.set(0.15, -0.05, -0.42);
      turret.add(dome);
      const intercom = buildIntercomBox();
      intercom.position.set(-0.88, -0.32, 0.12);
      intercom.rotation.y = Math.PI / 2;
      turret.add(intercom);
      const ext = buildFireExtinguisher();
      ext.position.set(0.86, -0.58, 0.38);
      turret.add(ext);
      const fuRack = new THREE.Mesh(boxGeo(0.24, 0.42, 0.48), interiorGray);
      fuRack.position.set(-0.84, -0.56, -0.34);
      turret.add(fuRack);
      const fuDial = new THREE.Mesh(
        cylGeo(0.036, 0.036, 0.015, 12),
        stdMat(0xffb84d, 0.3, 0, THREE.FrontSide, 0xd97706, 0.75)
      );
      fuDial.rotation.z = Math.PI / 2;
      fuDial.position.set(-0.715, -0.46, -0.28);
      turret.add(fuDial);

      // Massive 88mm KwK 36 L/56 gun pivot: external mantlet + long stepped barrel + muzzle brake + detailed breech!
      tigerGunPivot = new THREE.Group();
      tigerGunPivot.position.set(0, -0.26, -1.04);
      turret.add(tigerGunPivot);

      const mantlet = new THREE.Mesh(boxGeo(1.18, 0.38, 0.24), dunkDark);
      mantlet.position.set(0, 0.04, -0.14);
      tigerGunPivot.add(mantlet);
      const coaxPort = new THREE.Mesh(cylGeo(0.025, 0.028, 0.32, 8), steel);
      coaxPort.rotation.x = Math.PI / 2;
      coaxPort.position.set(0.26, 0.04, -0.28);
      tigerGunPivot.add(coaxPort);

      tigerRecoilGroup = new THREE.Group();
      tigerGunPivot.add(tigerRecoilGroup);

      // Exterior 2-stage 88mm barrel + big double-baffle muzzle brake (visible when hatch open!)
      const barrelRear = new THREE.Mesh(cylGeo(0.072, 0.088, 1.5, 14), dunkelgelb);
      barrelRear.rotation.x = Math.PI / 2;
      barrelRear.position.set(0, 0.04, -0.96);
      tigerRecoilGroup.add(barrelRear);
      const barrelFront = new THREE.Mesh(cylGeo(0.058, 0.068, 1.65, 14), dunkelgelb);
      barrelFront.rotation.x = Math.PI / 2;
      barrelFront.position.set(0, 0.04, -2.48);
      tigerRecoilGroup.add(barrelFront);
      const brakeA = new THREE.Mesh(cylGeo(0.115, 0.115, 0.12, 14), steel);
      brakeA.rotation.x = Math.PI / 2;
      brakeA.position.set(0, 0.04, -3.35);
      tigerRecoilGroup.add(brakeA);
      const brakeB = new THREE.Mesh(cylGeo(0.118, 0.105, 0.12, 14), steel);
      brakeB.rotation.x = Math.PI / 2;
      brakeB.position.set(0, 0.04, -3.51);
      tigerRecoilGroup.add(brakeB);

      const detailedBreech = buildDetailedBreech(true);
      detailedBreech.scale.set(1.22, 1.22, 1.18);
      detailedBreech.position.set(0, -0.08, 0.44);
      tigerRecoilGroup.add(detailedBreech);

      // TZF 9b telescopic gunner sight housing + handwheels on left of breech
      const tzfTube = new THREE.Mesh(cylGeo(0.036, 0.042, 0.44, 12), steel);
      tzfTube.rotation.x = Math.PI / 2;
      tzfTube.position.set(-0.28, -0.02, 0.34);
      tigerGunPivot.add(tzfTube);
      const tzfWheel = new THREE.Mesh(torusGeo(0.085, 0.014, 8, 18), brass);
      tzfWheel.position.set(-0.34, -0.26, 0.38);
      tigerGunPivot.add(tzfWheel);

      // Ready-rack 88mm Pzgr 39 brass shells along right turret wall
      for (let i = 0; i < 6; i++) {
        const sh = buildShell75(true);
        sh.scale.set(1.2, 1.32, 1.2);
        sh.position.set(0.84, -0.92, -0.44 + i * 0.13);
        turret.add(sh);
      }

      // Seated 3D German Gunner & Loader crewmates inside Tiger turret (black Panzerjacke)
      const gunner = buildCrewMember(0x22252a, 0x16181a, 0x1a1c1f);
      gunner.position.set(-0.38, -0.66, -0.34);
      turret.add(gunner);

      const loader = buildCrewMember(0x22252a, 0x16181a, 0x1a1c1f);
      loader.position.set(0.46, -0.64, -0.08);
      loader.rotation.y = 0.72;
      turret.add(loader);

      // Cupola hatch lid swinging open cleanly to the left
      tigerHatchPivot = new THREE.Group();
      tigerHatchPivot.position.set(-0.44, 0.145, 0);
      const lidOut = new THREE.Mesh(cylGeo(0.44, 0.47, 0.065, 22), dunkelgelb);
      lidOut.position.set(0.44, 0.032, 0);
      tigerHatchPivot.add(lidOut);
      const lidIn = new THREE.Mesh(cylGeo(0.42, 0.42, 0.016, 22), interiorGray);
      lidIn.position.set(0.44, 0.0, 0);
      tigerHatchPivot.add(lidIn);
      const lidPad = new THREE.Mesh(cylGeo(0.32, 0.32, 0.025, 18), leather);
      lidPad.position.set(0.44, -0.012, 0);
      tigerHatchPivot.add(lidPad);
      const lockHandle = new THREE.Mesh(boxGeo(0.28, 0.022, 0.026), steel);
      lockHandle.position.set(0.62, -0.022, 0);
      tigerHatchPivot.add(lockHandle);
      g.add(tigerHatchPivot);

      return g;
    }

    function buildSovietCupola(isKV1: boolean): THREE.Group {
      const g = new THREE.Group();
      const castWhite = stdMat(isKV1 ? 0xc2c5b8 : 0xc9ccb9, 0.78, 0.1, THREE.DoubleSide);
      const sovietGreen = stdMat(isKV1 ? 0x3b4a2b : 0x455833, 0.82, 0.14, THREE.DoubleSide);
      const greenDark = stdMat(isKV1 ? 0x2e3b22 : 0x364628, 0.82, 0.16, THREE.DoubleSide);
      const interiorGray = stdMat(0x2d322c, 0.68, 0.42);
      const steel = stdMat(0x1f2321, 0.48, 0.72);
      const brass = stdMat(0xc09b3e, 0.36, 0.74);
      const leather = stdMat(0x221c16, 0.88, 0.05);
      const glassMat = createArmoredGlassMaterial();

      const R = isKV1 ? 0.43 : 0.39;
      const slits = isKV1 ? 6 : 4;
      const slitY = 0.02;
      const slitH = 0.068;
      for (let i = 0; i < slits; i++) {
        const a = (i / slits) * Math.PI * 2;
        const wa = a + Math.PI / slits;

        const postIn = new THREE.Mesh(boxGeo(0.18, 0.25, 0.08), interiorGray);
        postIn.position.set(Math.sin(wa) * R, 0.015, -Math.cos(wa) * R);
        postIn.rotation.y = -wa;
        g.add(postIn);

        const postOut = new THREE.Mesh(boxGeo(0.2, 0.26, 0.03), sovietGreen);
        postOut.position.set(Math.sin(wa) * (R + 0.04), 0.015, -Math.cos(wa) * (R + 0.04));
        postOut.rotation.y = -wa;
        g.add(postOut);

        const glassBlock = new THREE.Mesh(boxGeo(0.22, slitH, 0.038), glassMat);
        glassBlock.position.set(Math.sin(a) * R, slitY, -Math.cos(a) * R);
        glassBlock.rotation.y = -a;
        g.add(glassBlock);

        const brow = new THREE.Mesh(boxGeo(0.4, 0.08, 0.088), interiorGray);
        brow.position.set(Math.sin(a) * R, slitY + slitH / 2 + 0.04, -Math.cos(a) * R);
        brow.rotation.y = -a;
        g.add(brow);
        const sill = new THREE.Mesh(boxGeo(0.4, 0.08, 0.088), castWhite);
        sill.position.set(Math.sin(a) * R, slitY - slitH / 2 - 0.04, -Math.cos(a) * R);
        sill.rotation.y = -a;
        g.add(sill);

        [-0.095, 0.095].forEach((off) => {
          const clamp = new THREE.Mesh(boxGeo(0.02, slitH + 0.028, 0.09), steel);
          clamp.position.set(
            Math.sin(a) * R + Math.cos(a) * off,
            slitY,
            -Math.cos(a) * R + Math.sin(a) * off
          );
          clamp.rotation.y = -a;
          g.add(clamp);
        });
      }

      const ringPad = new THREE.Mesh(torusGeo(R - 0.01, 0.032, 10, 22), leather);
      ringPad.rotation.x = Math.PI / 2;
      ringPad.position.set(0, -0.125, 0);
      g.add(ringPad);

      // Turret group offset relative to commander hatch
      const turret = new THREE.Group();
      turret.position.set(isKV1 ? -0.14 : -0.16, -0.2, -0.12);
      g.add(turret);

      const cacheKey = isKV1 ? 'kv1-roof' : 't34-roof';
      let roofGeo = geoCache.get(cacheKey);
      let ceilGeo = geoCache.get(`${cacheKey}-ceil`);
      if (!roofGeo || !ceilGeo) {
        const roofShape = new THREE.Shape();
        if (isKV1) {
          roofShape.moveTo(-0.78, -0.96);
          roofShape.lineTo(0.78, -0.96);
          roofShape.lineTo(0.84, 0.25);
          roofShape.lineTo(0.68, 1.06);
          roofShape.lineTo(-0.68, 1.06);
          roofShape.lineTo(-0.84, 0.25);
        } else {
          // Cast hexagonal T-34/76 roof
          roofShape.moveTo(-0.64, -0.92);
          roofShape.lineTo(0.64, -0.92);
          roofShape.lineTo(0.82, -0.14);
          roofShape.lineTo(0.6, 0.88);
          roofShape.lineTo(-0.6, 0.88);
          roofShape.lineTo(-0.82, -0.14);
        }
        roofShape.closePath();
        const hole = new THREE.Path();
        hole.absarc(isKV1 ? 0.14 : 0.16, -0.12, R - 0.01, 0, Math.PI * 2, true);
        roofShape.holes.push(hole);

        roofGeo = new THREE.ExtrudeGeometry(roofShape, {
          depth: 0.052,
          bevelEnabled: true,
          bevelThickness: 0.01,
          bevelSize: 0.012,
          bevelSegments: 1,
          curveSegments: 16,
        });
        roofGeo.rotateX(-Math.PI / 2);
        geoCache.set(cacheKey, roofGeo);

        ceilGeo = new THREE.ShapeGeometry(roofShape, 16);
        ceilGeo.rotateX(-Math.PI / 2);
        geoCache.set(`${cacheKey}-ceil`, ceilGeo);
      }

      const roofExt = new THREE.Mesh(roofGeo, sovietGreen);
      roofExt.position.y = -0.02;
      turret.add(roofExt);
      const roofInt = new THREE.Mesh(ceilGeo, castWhite);
      roofInt.position.y = -0.024;
      turret.add(roofInt);

      // Exterior roof fittings: twin loader hatch, PT-4-7 periscope hood, ventilator dome
      const loaderHatch = new THREE.Mesh(cylGeo(0.24, 0.26, 0.05, 14), greenDark);
      loaderHatch.position.set(isKV1 ? -0.34 : -0.3, 0.06, -0.08);
      turret.add(loaderHatch);
      const ptHood = new THREE.Mesh(boxGeo(0.18, 0.11, 0.22), greenDark);
      ptHood.position.set(0.22, 0.08, -0.64);
      turret.add(ptHood);
      const vent = new THREE.Mesh(cylGeo(0.11, 0.13, 0.07, 12), greenDark);
      vent.position.set(0, 0.07, 0.42);
      turret.add(vent);

      // Cast white interior turret wall, traverse ring & floor
      const wallR = isKV1 ? 0.94 : 0.84;
      const wall = new THREE.Mesh(cylGeo(wallR, wallR + 0.04, 0.96, 20, 1, true), castWhite);
      wall.position.set(0, -0.5, 0);
      turret.add(wall);
      const ringGear = new THREE.Mesh(torusGeo(wallR - 0.02, 0.036, 8, 24), steel);
      ringGear.rotation.x = Math.PI / 2;
      ringGear.position.set(0, -0.9, 0);
      turret.add(ringGear);
      const floor = new THREE.Mesh(cylGeo(wallR - 0.02, wallR - 0.02, 0.04, 18), interiorGray);
      floor.position.set(0, -0.98, 0);
      turret.add(floor);

      // Interior equipment: dome light, 9-RM radio rack, intercom, fire extinguisher, DT coax drum
      const dome = buildDomeLight();
      dome.position.set(-0.08, -0.05, -0.4);
      turret.add(dome);
      const intercom = buildIntercomBox();
      intercom.position.set(wallR - 0.12, -0.3, 0.12);
      intercom.rotation.y = -Math.PI / 2;
      turret.add(intercom);
      const ext = buildFireExtinguisher();
      ext.position.set(-(wallR - 0.14), -0.56, 0.34);
      turret.add(ext);
      const radioRack = new THREE.Mesh(boxGeo(0.22, 0.38, 0.44), interiorGray);
      radioRack.position.set(wallR - 0.18, -0.5, -0.28);
      turret.add(radioRack);
      const radioDial = new THREE.Mesh(
        cylGeo(0.034, 0.034, 0.014, 12),
        stdMat(0x28452e, 0.3, 0, THREE.FrontSide, 0x4ade80, 0.72)
      );
      radioDial.rotation.z = Math.PI / 2;
      radioDial.position.set(wallR - 0.295, -0.44, -0.24);
      turret.add(radioDial);

      // 76.2mm F-34 / ZiS-5 gun pivot with exterior mantlet, recoil fairing, long barrel & detailed breech
      const gPivot = new THREE.Group();
      gPivot.position.set(0, -0.26, -0.92);
      turret.add(gPivot);

      const mantlet = new THREE.Mesh(boxGeo(isKV1 ? 0.88 : 0.72, 0.32, 0.24), greenDark);
      mantlet.position.set(0, 0.04, -0.12);
      gPivot.add(mantlet);
      const recoilFairing = new THREE.Mesh(boxGeo(0.24, 0.22, 0.56), greenDark);
      recoilFairing.position.set(0, -0.04, -0.44);
      gPivot.add(recoilFairing);

      const rGroup = new THREE.Group();
      gPivot.add(rGroup);

      const barrel = new THREE.Mesh(cylGeo(0.048, 0.064, 2.38, 12), sovietGreen);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.04, -1.36);
      rGroup.add(barrel);

      const detailedBreech = buildDetailedBreech(false);
      detailedBreech.position.set(0, -0.08, 0.42);
      rGroup.add(detailedBreech);

      // Coaxial DT machine gun + pan magazine beside breech
      const dtBody = new THREE.Mesh(cylGeo(0.024, 0.028, 0.48, 8), steel);
      dtBody.rotation.x = Math.PI / 2;
      dtBody.position.set(0.22, -0.02, 0.22);
      gPivot.add(dtBody);
      const dtPan = new THREE.Mesh(cylGeo(0.085, 0.085, 0.032, 12), steel);
      dtPan.position.set(0.22, 0.04, 0.28);
      gPivot.add(dtPan);

      // TMFD-7 sight tube + brass elevation handwheel
      const tmfdTube = new THREE.Mesh(cylGeo(0.03, 0.034, 0.38, 10), steel);
      tmfdTube.rotation.x = Math.PI / 2;
      tmfdTube.position.set(-0.22, -0.02, 0.32);
      gPivot.add(tmfdTube);
      const elevW = new THREE.Mesh(torusGeo(0.075, 0.012, 8, 16), brass);
      elevW.position.set(-0.28, -0.24, 0.34);
      gPivot.add(elevW);

      // 76.2mm brass ready-ammo shells
      for (let i = 0; i < 5; i++) {
        const sh = buildShell75(false);
        sh.position.set(-(wallR - 0.16), -0.88, -0.34 + i * 0.12);
        turret.add(sh);
      }

      // Seated 3D Soviet Gunner & Loader crewmates in Gymnastiorka + dark Shlemofon helmet
      const gunner = buildCrewMember(0x6b6344, 0x3a3626, 0x191b1a);
      gunner.position.set(-0.34, -0.64, -0.24);
      turret.add(gunner);

      if (isKV1) {
        const loader = buildCrewMember(0x6b6344, 0x3a3626, 0x191b1a);
        loader.position.set(0.36, -0.64, 0.08);
        loader.rotation.y = 0.85;
        turret.add(loader);
      }

      // Authentic forward-hinged Soviet turret hatch lid (commander leans sideways past it when open!)
      const hPivot = new THREE.Group();
      hPivot.position.set(0, 0.135, -R);
      const lidOut = new THREE.Mesh(cylGeo(R + 0.015, R + 0.03, 0.058, 18), sovietGreen);
      lidOut.position.set(0, 0.028, R);
      hPivot.add(lidOut);
      const lidIn = new THREE.Mesh(cylGeo(R - 0.01, R - 0.01, 0.015, 18), castWhite);
      lidIn.position.set(0, 0.0, R);
      hPivot.add(lidIn);
      const lidPad = new THREE.Mesh(cylGeo(R * 0.72, R * 0.72, 0.024, 16), leather);
      lidPad.position.set(0, -0.012, R);
      hPivot.add(lidPad);
      const hatchLatch = new THREE.Mesh(boxGeo(0.2, 0.022, 0.026), steel);
      hatchLatch.position.set(0, -0.02, R * 1.48);
      hPivot.add(hatchLatch);
      g.add(hPivot);

      if (isKV1) {
        kv1HatchPivot = hPivot;
        kv1GunPivot = gPivot;
        kv1RecoilGroup = rGroup;
      } else {
        t34HatchPivot = hPivot;
        t34GunPivot = gPivot;
        t34RecoilGroup = rGroup;
      }
      return g;
    }

    // 4 Dedicated First-Person 3D Crew Station Compartments (Z key) with faction-accurate crewmates
    function buildGunnerStation(): THREE.Group {
      const g = new THREE.Group();
      const wallMat = stdMat(0x52564d, 0.78, 0.2, THREE.DoubleSide);
      const creamWall = stdMat(0x8a897b, 0.78, 0.14, THREE.DoubleSide);
      const steel = stdMat(0x1f2326, 0.46, 0.72);
      const opticRim = stdMat(0x141718, 0.38, 0.78);
      const brass = stdMat(0xb6923d, 0.36, 0.74);
      const rubber = stdMat(0x181818, 0.92, 0.05);

      // Turret front armor wall with clean optical aperture centered at (0, 0, -0.78)
      const topWall = new THREE.Mesh(boxGeo(2.2, 0.72, 0.12), wallMat);
      topWall.position.set(0, 0.52, -0.78);
      g.add(topWall);
      const botWall = new THREE.Mesh(boxGeo(2.2, 0.78, 0.12), wallMat);
      botWall.position.set(0, -0.56, -0.78);
      g.add(botWall);
      const leftWall = new THREE.Mesh(boxGeo(0.88, 0.42, 0.12), wallMat);
      leftWall.position.set(-0.68, 0, -0.78);
      g.add(leftWall);
      const rightWall = new THREE.Mesh(boxGeo(0.88, 0.42, 0.12), wallMat);
      rightWall.position.set(0.68, 0, -0.78);
      g.add(rightWall);

      // Curved turret interior armor wall + structural ribs + dome light + intercom
      const sideEnc = new THREE.Mesh(cylGeo(1.18, 1.2, 1.48, 20, 1, true), creamWall);
      sideEnc.position.set(0.18, -0.1, 0.05);
      g.add(sideEnc);
      const turretRing = new THREE.Mesh(torusGeo(1.14, 0.038, 8, 24), steel);
      turretRing.rotation.x = Math.PI / 2;
      turretRing.position.set(0.18, -0.68, 0.05);
      g.add(turretRing);
      const dome = buildDomeLight();
      dome.position.set(0.22, 0.56, -0.18);
      g.add(dome);
      const intercom = buildIntercomBox();
      intercom.position.set(-0.62, -0.08, -0.34);
      intercom.rotation.y = Math.PI / 2;
      g.add(intercom);

      // Armored telescopic sight hood + rubber brow pad + elevation clinometer
      const hoodRing = new THREE.Mesh(cylGeo(0.23, 0.26, 0.28, 20, 1, true), opticRim);
      hoodRing.rotation.x = Math.PI / 2;
      hoodRing.position.set(0, 0, -0.62);
      g.add(hoodRing);
      const browPad = new THREE.Mesh(boxGeo(0.32, 0.068, 0.095), rubber);
      browPad.position.set(0, 0.185, -0.45);
      g.add(browPad);

      // Elevation & traverse brass/steel handwheels + firing foot pedals
      gunnerWheelTrav = new THREE.Mesh(torusGeo(0.105, 0.016, 8, 18), brass);
      gunnerWheelTrav.position.set(-0.26, -0.26, -0.52);
      g.add(gunnerWheelTrav);
      const crank1 = new THREE.Mesh(cylGeo(0.015, 0.015, 0.09, 8), steel);
      crank1.rotation.x = Math.PI / 2;
      crank1.position.set(-0.26, -0.17, -0.47);
      g.add(crank1);

      gunnerWheelEl = new THREE.Mesh(torusGeo(0.105, 0.016, 8, 18), steel);
      gunnerWheelEl.rotation.y = Math.PI / 2;
      gunnerWheelEl.position.set(0.23, -0.25, -0.52);
      g.add(gunnerWheelEl);

      // Glowing rangefinder drum dial & turret azimuth ring indicator
      const dial = new THREE.Mesh(
        cylGeo(0.055, 0.055, 0.03, 14),
        stdMat(0x263228, 0.4, 0.2, THREE.FrontSide, 0x5aa864, 0.65)
      );
      dial.rotation.x = Math.PI / 2;
      dial.position.set(-0.28, 0.06, -0.66);
      g.add(dial);
      const azDial = new THREE.Mesh(
        cylGeo(0.044, 0.044, 0.024, 14),
        stdMat(0x2b2316, 0.4, 0.2, THREE.FrontSide, 0xfbbf24, 0.62)
      );
      azDial.rotation.x = Math.PI / 2;
      azDial.position.set(-0.28, -0.07, -0.66);
      g.add(azDial);

      // Detailed recoiling main gun breech & brass guard right beside gunner's right shoulder
      gunnerRecoilGroup = new THREE.Group();
      const detailedBreech = buildDetailedBreech(true);
      detailedBreech.position.set(0.48, -0.12, -0.38);
      gunnerRecoilGroup.add(detailedBreech);
      g.add(gunnerRecoilGroup);

      // Visible Loader crewmate across the breech on the right side!
      addFactionCrew(g, 0.84, -0.38, -0.06, 0.95);

      return g;
    }

    function buildLoaderStation(): THREE.Group {
      const g = new THREE.Group();
      const wallMat = stdMat(0x52564d, 0.76, 0.18, THREE.DoubleSide);
      const creamWall = stdMat(0x8f8e7f, 0.78, 0.12, THREE.DoubleSide);
      const steel = stdMat(0x1f2224, 0.46, 0.72);
      const brass = stdMat(0xc79e3b, 0.32, 0.78);
      const projectile = stdMat(0x2a2f2a, 0.45, 0.55);

      // Turret perimeter with forward armored periscope opening
      const topWall = new THREE.Mesh(boxGeo(2.2, 0.68, 0.12), wallMat);
      topWall.position.set(0, 0.52, -0.82);
      g.add(topWall);
      const botWall = new THREE.Mesh(boxGeo(2.2, 0.78, 0.12), wallMat);
      botWall.position.set(0, -0.58, -0.82);
      g.add(botWall);
      const leftWall = new THREE.Mesh(boxGeo(0.84, 0.44, 0.12), wallMat);
      leftWall.position.set(-0.74, 0, -0.82);
      g.add(leftWall);
      const rightWall = new THREE.Mesh(boxGeo(0.84, 0.44, 0.12), wallMat);
      rightWall.position.set(0.74, 0, -0.82);
      g.add(rightWall);

      const enclosure = new THREE.Mesh(cylGeo(1.18, 1.2, 1.48, 20, 1, true), creamWall);
      enclosure.position.set(-0.15, -0.1, 0.05);
      g.add(enclosure);
      const dome = buildDomeLight();
      dome.position.set(-0.1, 0.56, -0.2);
      g.add(dome);
      const ext = buildFireExtinguisher();
      ext.position.set(0.76, -0.28, 0.22);
      g.add(ext);
      const intercom = buildIntercomBox();
      intercom.position.set(0.78, 0.06, -0.18);
      intercom.rotation.y = -Math.PI / 2;
      g.add(intercom);

      // Detailed recoiling main breech block to the loader's left-center
      loaderRecoilGroup = new THREE.Group();
      const detailedBreech = buildDetailedBreech(false);
      detailedBreech.position.set(-0.36, -0.14, -0.4);
      loaderRecoilGroup.add(detailedBreech);
      g.add(loaderRecoilGroup);

      // Ready-ammo steel rack filled with detailed brass AP/HE rounds on right wall
      const rack = new THREE.Mesh(boxGeo(0.14, 0.78, 0.78), steel);
      rack.position.set(0.68, -0.22, -0.35);
      g.add(rack);
      for (let i = 0; i < 6; i++) {
        const sh = buildShell75(i % 2 === 0);
        sh.scale.set(1.25, 1.35, 1.25);
        sh.position.set(0.56, -0.56, -0.58 + i * 0.115);
        g.add(sh);
      }

      // Animated shell being rammed into the breech when reloading!
      loaderShellGroup = new THREE.Group();
      const actCasing = new THREE.Mesh(cylGeo(0.038, 0.04, 0.42, 10), brass);
      actCasing.rotation.x = Math.PI / 2;
      loaderShellGroup.add(actCasing);
      const actNose = new THREE.Mesh(coneGeo(0.038, 0.15, 10), projectile);
      actNose.rotation.x = -Math.PI / 2;
      actNose.position.set(0, 0, -0.28);
      loaderShellGroup.add(actNose);
      loaderShellGroup.position.set(0.12, -0.24, -0.28);
      g.add(loaderShellGroup);

      // Visible Gunner crewmate across the breech on the left side!
      addFactionCrew(g, -0.78, -0.36, -0.16, -0.85);

      return g;
    }

    function buildDriverStation(): THREE.Group {
      const g = new THREE.Group();
      const hullMat = stdMat(0x56594f, 0.76, 0.2, THREE.DoubleSide);
      const creamHull = stdMat(0x88877a, 0.78, 0.14, THREE.DoubleSide);
      const darkSteel = stdMat(0x1f2224, 0.48, 0.72);
      const brass = stdMat(0xb6923d, 0.38, 0.74);
      const grip = stdMat(0x161412, 0.88, 0.06);
      const gaugeAmber = stdMat(0x1d261c, 0.35, 0.2, THREE.FrontSide, 0xdca442, 0.78);
      const gaugeGreen = stdMat(0x16291c, 0.35, 0.2, THREE.FrontSide, 0x4ade80, 0.72);
      const glassMat = createArmoredGlassMaterial();

      // Sloped armored front glacis with wide horizontal driver's vision-block slit at eye level
      const upperGlacis = new THREE.Mesh(boxGeo(2.35, 0.68, 0.14), hullMat);
      upperGlacis.position.set(0, 0.46, -0.78);
      upperGlacis.rotation.x = 0.24;
      g.add(upperGlacis);

      const lowerGlacis = new THREE.Mesh(boxGeo(2.35, 0.74, 0.14), hullMat);
      lowerGlacis.position.set(0, -0.49, -0.76);
      lowerGlacis.rotation.x = -0.18;
      g.add(lowerGlacis);

      const leftPillar = new THREE.Mesh(boxGeo(0.68, 0.36, 0.16), hullMat);
      leftPillar.position.set(-0.78, 0, -0.78);
      g.add(leftPillar);
      const rightPillar = new THREE.Mesh(boxGeo(0.68, 0.36, 0.16), hullMat);
      rightPillar.position.set(0.78, 0, -0.78);
      g.add(rightPillar);

      // Heavy vision-block armored frame + tinted armored glass strip
      const frameTop = new THREE.Mesh(boxGeo(0.92, 0.045, 0.12), darkSteel);
      frameTop.position.set(0, 0.135, -0.71);
      g.add(frameTop);
      const frameBot = new THREE.Mesh(boxGeo(0.92, 0.045, 0.12), darkSteel);
      frameBot.position.set(0, -0.135, -0.71);
      g.add(frameBot);
      const visorGlass = new THREE.Mesh(boxGeo(0.88, 0.22, 0.025), glassMat);
      visorGlass.position.set(0, 0, -0.74);
      g.add(visorGlass);

      // Hull side armor, overhead deck, dome light, intercom & transmission gearbox housing
      const sideL = new THREE.Mesh(boxGeo(0.12, 1.38, 1.9), creamHull);
      sideL.position.set(-0.78, -0.12, 0.02);
      g.add(sideL);
      const sideR = new THREE.Mesh(boxGeo(0.12, 1.38, 1.9), creamHull);
      sideR.position.set(1.12, -0.12, 0.02);
      g.add(sideR);
      const ceiling = new THREE.Mesh(boxGeo(2.05, 0.1, 1.7), hullMat);
      ceiling.position.set(0.16, 0.56, 0.02);
      g.add(ceiling);
      const dome = buildDomeLight();
      dome.position.set(0.18, 0.5, -0.18);
      g.add(dome);
      const intercom = buildIntercomBox();
      intercom.position.set(-0.69, -0.06, -0.26);
      intercom.rotation.y = Math.PI / 2;
      g.add(intercom);

      // Central transmission housing & gearstick
      const gearbox = new THREE.Mesh(boxGeo(0.32, 0.34, 0.54), darkSteel);
      gearbox.position.set(0.36, -0.58, -0.44);
      g.add(gearbox);
      const gearRod = new THREE.Mesh(cylGeo(0.013, 0.015, 0.32, 8), darkSteel);
      gearRod.position.set(0.32, -0.34, -0.44);
      gearRod.rotation.z = 0.14;
      g.add(gearRod);
      const gearKnob = new THREE.Mesh(sphereGeo(0.032, 10, 10), brass);
      gearKnob.position.set(0.29, -0.18, -0.44);
      g.add(gearKnob);

      // Illuminated instrument dashboard (RPM, speedometer, fuel, oil pressure)
      const dash = new THREE.Mesh(boxGeo(0.58, 0.18, 0.08), darkSteel);
      dash.position.set(-0.34, -0.24, -0.66);
      dash.rotation.x = -0.25;
      g.add(dash);
      for (let i = 0; i < 4; i++) {
        const dial = new THREE.Mesh(cylGeo(0.042, 0.042, 0.022, 12), i % 2 === 0 ? gaugeAmber : gaugeGreen);
        dial.rotation.x = Math.PI / 2 - 0.25;
        dial.position.set(-0.52 + i * 0.12, -0.24, -0.62);
        g.add(dial);
      }

      // Twin animated steering levers
      driverLeverL = new THREE.Group();
      driverLeverL.position.set(-0.18, -0.58, -0.52);
      const rodL = new THREE.Mesh(cylGeo(0.018, 0.022, 0.44, 8), darkSteel);
      rodL.position.set(0, 0.22, 0);
      driverLeverL.add(rodL);
      const handleL = new THREE.Mesh(cylGeo(0.028, 0.026, 0.11, 8), grip);
      handleL.position.set(0, 0.44, 0);
      driverLeverL.add(handleL);
      g.add(driverLeverL);

      driverLeverR = new THREE.Group();
      driverLeverR.position.set(0.18, -0.58, -0.52);
      const rodR = new THREE.Mesh(cylGeo(0.018, 0.022, 0.44, 8), darkSteel);
      rodR.position.set(0, 0.22, 0);
      driverLeverR.add(rodR);
      const handleR = new THREE.Mesh(cylGeo(0.028, 0.026, 0.11, 8), grip);
      handleR.position.set(0, 0.44, 0);
      driverLeverR.add(handleR);
      g.add(driverLeverR);

      // Visible Radio Operator / Bow Gunner sitting to the Driver's right!
      addFactionCrew(g, 0.72, -0.32, -0.08, 0.35);

      return g;
    }

    function buildRadioStation(): THREE.Group {
      const g = new THREE.Group();
      const hullMat = stdMat(0x54574e, 0.76, 0.2, THREE.DoubleSide);
      const creamHull = stdMat(0x88877a, 0.78, 0.14, THREE.DoubleSide);
      const radioBox = stdMat(0x262b29, 0.54, 0.56);
      const steel = stdMat(0x1f2224, 0.46, 0.72);
      const tubeGlow = stdMat(0x2c1d10, 0.35, 0.2, THREE.FrontSide, 0xff9b38, 0.88);
      const dialGlow = stdMat(0x16291c, 0.35, 0.2, THREE.FrontSide, 0x4ee67e, 0.82);
      const brass = stdMat(0xc49c3c, 0.36, 0.74);

      // Sloped bow glacis with open bow-MG & observation aperture
      const upperGlacis = new THREE.Mesh(boxGeo(2.35, 0.68, 0.14), hullMat);
      upperGlacis.position.set(0, 0.46, -0.78);
      upperGlacis.rotation.x = 0.22;
      g.add(upperGlacis);
      const lowerGlacis = new THREE.Mesh(boxGeo(2.35, 0.74, 0.14), hullMat);
      lowerGlacis.position.set(0, -0.5, -0.76);
      lowerGlacis.rotation.x = -0.16;
      g.add(lowerGlacis);
      const leftPillar = new THREE.Mesh(boxGeo(0.72, 0.4, 0.16), hullMat);
      leftPillar.position.set(-0.76, 0, -0.78);
      g.add(leftPillar);
      const rightPillar = new THREE.Mesh(boxGeo(0.72, 0.4, 0.16), hullMat);
      rightPillar.position.set(0.76, 0, -0.78);
      g.add(rightPillar);

      const sideR = new THREE.Mesh(boxGeo(0.12, 1.38, 1.9), creamHull);
      sideR.position.set(0.78, -0.12, 0.02);
      g.add(sideR);
      const sideL = new THREE.Mesh(boxGeo(0.12, 1.38, 1.9), creamHull);
      sideL.position.set(-1.12, -0.12, 0.02);
      g.add(sideL);
      const ceiling = new THREE.Mesh(boxGeo(2.05, 0.1, 1.7), hullMat);
      ceiling.position.set(-0.16, 0.56, 0.02);
      g.add(ceiling);
      const dome = buildDomeLight();
      dome.position.set(-0.16, 0.5, -0.18);
      g.add(dome);
      const ext = buildFireExtinguisher();
      ext.position.set(0.68, -0.34, 0.24);
      g.add(ext);

      // WW2 Vacuum-Tube Radio Transceiver Rack + frequency dial + Morse key
      const transceiver = new THREE.Mesh(boxGeo(0.34, 0.48, 0.26), radioBox);
      transceiver.position.set(-0.56, -0.06, -0.54);
      transceiver.rotation.y = 0.32;
      g.add(transceiver);
      const freqDial = new THREE.Mesh(cylGeo(0.068, 0.068, 0.025, 14), dialGlow);
      freqDial.rotation.x = Math.PI / 2;
      freqDial.rotation.z = -0.32;
      freqDial.position.set(-0.48, 0.05, -0.42);
      g.add(freqDial);
      for (let t = 0; t < 3; t++) {
        const lamp = new THREE.Mesh(sphereGeo(0.018, 8, 8), tubeGlow);
        lamp.position.set(-0.56 + t * 0.055, -0.14, -0.4);
        g.add(lamp);
      }
      const morseBase = new THREE.Mesh(boxGeo(0.12, 0.03, 0.16), brass);
      morseBase.position.set(-0.44, -0.34, -0.46);
      g.add(morseBase);
      const ammoDrum = new THREE.Mesh(cylGeo(0.095, 0.095, 0.06, 14), steel);
      ammoDrum.position.set(0.46, -0.28, -0.52);
      g.add(ammoDrum);

      // Ball-mount Bow Machine Gun aimed straight out the firing port
      radioMgPivot = new THREE.Group();
      radioMgPivot.position.set(0.14, -0.16, -0.66);
      const ballMount = new THREE.Mesh(sphereGeo(0.13, 12, 12), steel);
      radioMgPivot.add(ballMount);
      const receiver = new THREE.Mesh(boxGeo(0.09, 0.11, 0.38), steel);
      receiver.position.set(0, 0, 0.16);
      radioMgPivot.add(receiver);
      const grip = new THREE.Mesh(boxGeo(0.05, 0.14, 0.05), stdMat(0x3a2a1c, 0.85, 0.05));
      grip.position.set(0, -0.1, 0.28);
      grip.rotation.x = 0.25;
      radioMgPivot.add(grip);
      const barrel = new THREE.Mesh(cylGeo(0.022, 0.026, 0.44, 8), steel);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.01, -0.24);
      radioMgPivot.add(barrel);
      radioMgFlash = new THREE.Mesh(
        sphereGeo(0.085, 8, 8),
        stdMat(0xffdd78, 0.2, 0, THREE.FrontSide, 0xffaa28, 2.2)
      );
      radioMgFlash.position.set(0, 0.01, -0.48);
      radioMgFlash.visible = false;
      radioMgPivot.add(radioMgFlash);
      g.add(radioMgPivot);

      // Visible Driver sitting to the Radio Operator's left!
      addFactionCrew(g, -0.72, -0.32, -0.08, -0.35);

      return g;
    }

    const groups = [
      buildShermanCupola(),
      buildPanzerCupola(),
      buildHellcatCupola(),
      buildStugCupola(),
      buildTigerCupola(),
      buildSovietCupola(false),
      buildSovietCupola(true),
    ];
    const bodies = [
      buildCommander(0x5c533c), // Sherman US
      buildCommander(0x282b30), // Panzer IV black Panzerjacke
      buildCommander(0x5c533c), // M18 Hellcat US
      buildCommander(0x4b5349), // StuG III Feldgrau
      buildCommander(0x23262b), // Tiger H1 black Panzerjacke
      buildCommander(0x6d6546), // T-34 Soviet Gymnastiorka
      buildCommander(0x665e41), // KV-1 Soviet Gymnastiorka
    ];
    const stationGroups: Record<Exclude<CrewStation, 'commander'>, THREE.Group> = {
      gunner: buildGunnerStation(),
      loader: buildLoaderStation(),
      driver: buildDriverStation(),
      radio: buildRadioStation(),
    };
    [...groups, ...bodies, ...Object.values(stationGroups)].forEach((o) => scene.add(o));

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let lastKey = '';
    let lastRenderAt = 0;
    let smoothOffX = 0;
    let smoothOffY = 0;
    let smoothOffZ = 0;
    let smoothRollZ = 0;
    let smoothPitchOff = 0;
    let smoothFovPx = 400;
    let lastFovInt = 400;
    let contextLost = false;

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
      lastKey = '';
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    return {
      isSoftwareGl,
      draw(
        ctx,
        side,
        yaw,
        pitch,
        hatch,
        gunEl = 0,
        gunRecoil = 0,
        camOffX = 0,
        camOffY = 0,
        camOffZ = 0,
        camRollZ = 0,
        camPitchOff = 0,
        fovPx = 400,
        hullRelYaw = yaw,
        m2Yaw = 0,
        m2El = 0,
        m2Rec = 0,
        station: CrewStation = 'commander',
        reloadProgress = 0,
        steerVal = 0,
        hullMgRec = 0
      ) {
        const damp = 0.24;
        smoothOffX += (camOffX - smoothOffX) * damp;
        smoothOffY += (camOffY - smoothOffY) * damp;
        smoothOffZ += (camOffZ - smoothOffZ) * damp;
        smoothRollZ += (camRollZ - smoothRollZ) * damp;
        smoothPitchOff += (camPitchOff - smoothPitchOff) * damp;
        smoothFovPx += (fovPx - smoothFovPx) * damp;

        const qSide = side >= 0 && side < groups.length ? side : 0;
        const gunRelYaw = qSide === 3 ? -(yaw - hullRelYaw) : 0;
        const activeYaw =
          station === 'driver' || station === 'radio'
            ? hullRelYaw
            : qSide === 3
              ? hullRelYaw
              : yaw;
        const qYaw = Math.round(activeYaw * 500);
        const qGunRel = Math.round(gunRelYaw * 500);
        const qPitch = Math.round((pitch + smoothPitchOff) * 500);
        const qHatch = Math.round(hatch * 250);
        const qGunEl = Math.round(gunEl * 500);
        const qRecoil = Math.round(gunRecoil * 100);
        const qM2Yaw = Math.round(m2Yaw * 400);
        const qM2El = Math.round(m2El * 400);
        const qM2Rec = Math.round(m2Rec * 80);
        const qRelProg = Math.round(reloadProgress * 80);
        const qSteer = Math.round(steerVal * 60);
        const qHullMg = Math.round(hullMgRec * 40);
        const qOx = Math.round(smoothOffX * 250);
        const qOy = Math.round(smoothOffY * 250);
        const qOz = Math.round(smoothOffZ * 250);
        const qRz = Math.round(smoothRollZ * 400);
        const qFov = Math.round(smoothFovPx);
        const key = `${station}|${qSide}|${qYaw}|${qGunRel}|${qPitch}|${qHatch}|${qGunEl}|${qRecoil}|${qM2Yaw}|${qM2El}|${qM2Rec}|${qRelProg}|${qSteer}|${qHullMg}|${qOx}|${qOy}|${qOz}|${qRz}|${qFov}`;
        const now = performance.now();
        const needsRedraw =
          key !== lastKey && (!isSoftwareGl || now - lastRenderAt >= 48 || lastKey === '');

        if (needsRedraw) {
          if (qFov !== lastFovInt) {
            lastFovInt = qFov;
            camera.fov = ((2 * Math.atan(270 / Math.max(240, qFov))) * 180) / Math.PI;
            camera.setViewOffset(960, 540, 0, 20, 960, 540);
            camera.updateProjectionMatrix();
          }
          const isCmd = station === 'commander';
          const isSoviet = qSide === 5 || qSide === 6;
          // On Soviet tanks (T-34/76 & KV-1), the forward-hinged hatch blocks straight ahead when open;
          // lean the commander cleanly to the right side of the hatch for an unobstructed forward view!
          const sovietLeanX = isCmd && isSoviet ? hatch * 0.44 : 0;
          const sovietLeanZ = isCmd && isSoviet ? -hatch * 0.08 : 0;
          const sovietLeanRoll = isCmd && isSoviet ? -hatch * 0.075 : 0;
          const eyeLift = isCmd ? (qSide === 2 ? hatch * 0.24 : isSoviet ? hatch * 0.48 : hatch * 0.5) : 0;

          const activeFaction: 'us' | 'ger' | 'ussr' =
            qSide === 0 || qSide === 2 ? 'us' : qSide === 5 || qSide === 6 ? 'ussr' : 'ger';
          for (const sc of stationCrewGroups) {
            sc.group.visible = sc.faction === activeFaction;
          }

          groups.forEach((o, i) => {
            o.visible = isCmd && i === qSide;
          });
          bodies.forEach((o, i) => {
            o.visible = isCmd && i === qSide;
            o.position.set(i === qSide ? sovietLeanX : 0, eyeLift, i === qSide ? sovietLeanZ : 0);
          });
          stationGroups.gunner.visible = station === 'gunner';
          stationGroups.loader.visible = station === 'loader';
          stationGroups.driver.visible = station === 'driver';
          stationGroups.radio.visible = station === 'radio';

          if (isCmd) {
            shermanHatchPivot.rotation.x = hatch * 1.95;
            panzerHatchPivot.rotation.z = hatch * 1.85;
            hellcatHatchPivot.position.y = 0.21;
            stugHatchPivot.rotation.z = hatch * 1.85;
            tigerHatchPivot.rotation.z = hatch * 1.85;
            t34HatchPivot.rotation.x = -hatch * 1.72;
            kv1HatchPivot.rotation.x = -hatch * 1.72;

            hellcatM2YawPivot.rotation.y = m2Yaw;
            hellcatM2PitchPivot.rotation.x = m2El;
            hellcatM2Recoil.position.z = m2Rec * 0.09;
            hellcatM2Flash.visible = m2Rec > 0.65;

            shermanGunPivot.rotation.x = gunEl;
            panzerGunPivot.rotation.x = gunEl;
            hellcatGunPivot.rotation.x = gunEl;
            stugGunPivot.rotation.x = gunEl;
            stugGunPivot.rotation.y = gunRelYaw;
            tigerGunPivot.rotation.x = gunEl;
            t34GunPivot.rotation.x = gunEl;
            kv1GunPivot.rotation.x = gunEl;

            shermanRecoilGroup.position.z = gunRecoil * 0.22;
            panzerRecoilGroup.position.z = gunRecoil * 0.22;
            hellcatRecoilGroup.position.z = gunRecoil * 0.22;
            stugRecoilGroup.position.z = gunRecoil * 0.22;
            tigerRecoilGroup.position.z = gunRecoil * 0.25;
            t34RecoilGroup.position.z = gunRecoil * 0.2;
            kv1RecoilGroup.position.z = gunRecoil * 0.22;
          } else if (station === 'gunner') {
            gunnerRecoilGroup.position.z = gunRecoil * 0.26;
            gunnerWheelTrav.rotation.z = yaw * 4;
            gunnerWheelEl.rotation.x = gunEl * 8;
          } else if (station === 'loader') {
            loaderRecoilGroup.position.z = gunRecoil * 0.28;
            const loadCurve = reloadProgress > 0.02 ? Math.sin(reloadProgress * Math.PI) : 0;
            loaderShellGroup.visible = reloadProgress > 0.02;
            loaderShellGroup.position.set(
              0.36 - loadCurve * 0.64,
              -0.28 + loadCurve * 0.14,
              -0.22 - loadCurve * 0.26
            );
          } else if (station === 'driver') {
            driverLeverL.rotation.x = steerVal < 0 ? 0.38 * Math.min(1, -steerVal) : -0.05;
            driverLeverR.rotation.x = steerVal > 0 ? 0.38 * Math.min(1, steerVal) : -0.05;
          } else if (station === 'radio') {
            radioMgPivot.position.z = -0.66 + hullMgRec * 0.06;
            radioMgFlash.visible = hullMgRec > 0.55;
          }

          camera.position.set(
            smoothOffX * (isCmd ? 1 : 0.45) + sovietLeanX,
            eyeLift + smoothOffY * (isCmd ? 1 : 0.45),
            smoothOffZ * (isCmd ? 1 : 0.45) + sovietLeanZ
          );
          camera.rotation.set(
            pitch + smoothPitchOff,
            isCmd ? activeYaw : activeYaw * 0.45,
            smoothRollZ + sovietLeanRoll,
            'YXZ'
          );
          renderer.render(scene, camera);
          lastKey = key;
          lastRenderAt = now;
        }
        if (contextLost) return;
        ctx.drawImage(renderer.domElement, 0, 0, 960, 540);
      },
      dispose() {
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored, false);
        geoCache.forEach((g) => g.dispose());
        geoCache.clear();
        matCache.forEach((m) => m.dispose());
        matCache.clear();
        renderer.dispose();
      },
    };
  } catch (e) {
    console.warn('Interior 3D no disponible', e);
    return null;
  }
}
