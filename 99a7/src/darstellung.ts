import * as THREE from 'three';

const FARBE_KOPF = 0xe53935;
const FARBE_SCHWANZ = 0x43a047;
const FARBE_MAUER = 0x78909c;
const FARBE_BODEN = 0x263238;
const FARBE_MUENZE = 0xffc107;

export class Darstellung {
  private renderer: THREE.WebGLRenderer;
  private szene = new THREE.Scene();
  private kamera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);

  private welt = new THREE.Group();
  private schlangenGruppe = new THREE.Group();
  private muenzGruppe = new THREE.Group();

  private hoehe = 0;
  private breite = 0;

  private teilGeometrie = new THREE.BoxGeometry(0.85, 0.85, 0.85);
  private mauerGeometrie = new THREE.BoxGeometry(1, 1, 1);

  private kopfMaterial = new THREE.MeshStandardMaterial({
    color: FARBE_KOPF,
  });

  private schwanzMaterial = new THREE.MeshStandardMaterial({
    color: FARBE_SCHWANZ,
  });

  private muenzGeometrie = new THREE.CylinderGeometry(0.35, 0.35, 0.1, 32);

  private muenzMaterial = new THREE.MeshStandardMaterial({
    color: FARBE_MUENZE,
    metalness: 0.8,
    roughness: 0.25,
    emissive: 0x332200,
  });

  private sonne: THREE.DirectionalLight;
  private resizeHandler: () => void;

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
    });

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.renderer.domElement);

    this.szene.background = new THREE.Color(0x10141c);

    this.szene.add(new THREE.AmbientLight(0xffffff, 0.6));

    this.sonne = new THREE.DirectionalLight(0xffffff, 1.6);

    this.sonne.position.set(-10, 25, 15);
    this.sonne.castShadow = true;
    this.sonne.shadow.mapSize.set(2048, 2048);

    this.szene.add(this.sonne);

    this.szene.add(this.welt, this.schlangenGruppe, this.muenzGruppe);

    this.resizeHandler = () => this.anpassen();

    window.addEventListener('resize', this.resizeHandler);

    this.anpassen();
  }

  private position(feld: number[], y = 0.5): THREE.Vector3 {
    const [zeile, spalte] = feld;

    return new THREE.Vector3(
      spalte - (this.breite - 1) / 2,
      y,
      zeile - (this.hoehe - 1) / 2
    );
  }

  baueWelt(hoehe: number, breite: number, mauern: number[][]): void {
    this.welt.clear();

    this.hoehe = hoehe;
    this.breite = breite;

    // Boden
    const boden = new THREE.Mesh(
      new THREE.PlaneGeometry(breite, hoehe),
      new THREE.MeshStandardMaterial({
        color: FARBE_BODEN,
      })
    );

    boden.rotation.x = -Math.PI / 2;
    boden.receiveShadow = true;

    this.welt.add(boden);

    // Gitter
    const punkte: THREE.Vector3[] = [];

    for (let x = 0; x <= breite; x++) {
      punkte.push(
        new THREE.Vector3(x - breite / 2, 0.01, -hoehe / 2),
        new THREE.Vector3(x - breite / 2, 0.01, hoehe / 2)
      );
    }

    for (let z = 0; z <= hoehe; z++) {
      punkte.push(
        new THREE.Vector3(-breite / 2, 0.01, z - hoehe / 2),
        new THREE.Vector3(breite / 2, 0.01, z - hoehe / 2)
      );
    }

    const gitter = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(punkte),
      new THREE.LineBasicMaterial({
        color: 0x37474f,
      })
    );

    this.welt.add(gitter);

    // Mauern
    let anzahl = 0;

    for (const reihe of mauern) {
      for (const wert of reihe) {
        if (wert === 1) anzahl++;
      }
    }

    if (anzahl > 0) {
      const mauerMesh = new THREE.InstancedMesh(
        this.mauerGeometrie,
        new THREE.MeshStandardMaterial({
          color: FARBE_MAUER,
        }),
        anzahl
      );

      mauerMesh.castShadow = true;
      mauerMesh.receiveShadow = true;

      const matrix = new THREE.Matrix4();
      let i = 0;

      for (let zeile = 0; zeile < hoehe; zeile++) {
        for (let spalte = 0; spalte < breite; spalte++) {
          if (mauern[zeile]?.[spalte] === 1) {
            matrix.makeTranslation(...this.position([zeile, spalte]).toArray());

            mauerMesh.setMatrixAt(i++, matrix);
          }
        }
      }

      mauerMesh.instanceMatrix.needsUpdate = true;
      this.welt.add(mauerMesh);
    }

    // Schatten
    const s = Math.max(breite, hoehe);
    const cam = this.sonne.shadow.camera;

    cam.left = -s;
    cam.right = s;
    cam.top = s;
    cam.bottom = -s;
    cam.updateProjectionMatrix();

    this.anpassen();
  }

  aktualisiere(
    schlange: number[][],
    muenzen: number[][],
    zeitSek: number
  ): void {
    // Schlange
    while (this.schlangenGruppe.children.length < schlange.length) {
      const teil = new THREE.Mesh(this.teilGeometrie, this.schwanzMaterial);

      teil.castShadow = true;
      this.schlangenGruppe.add(teil);
    }

    while (this.schlangenGruppe.children.length > schlange.length) {
      const teil =
        this.schlangenGruppe.children[this.schlangenGruppe.children.length - 1];

      this.schlangenGruppe.remove(teil);
    }

    schlange.forEach((feld, i) => {
      const teil = this.schlangenGruppe.children[i] as THREE.Mesh;

      teil.position.copy(this.position(feld, 0.45));

      teil.material = i === 0 ? this.kopfMaterial : this.schwanzMaterial;

      teil.scale.setScalar(i === 0 ? 1.1 : 1);
    });

    // Münzen
    while (this.muenzGruppe.children.length < muenzen.length) {
      const muenze = new THREE.Mesh(this.muenzGeometrie, this.muenzMaterial);

      muenze.rotation.x = Math.PI / 2;
      muenze.castShadow = true;

      const halter = new THREE.Group();
      halter.add(muenze);

      this.muenzGruppe.add(halter);
    }

    while (this.muenzGruppe.children.length > muenzen.length) {
      const halter =
        this.muenzGruppe.children[this.muenzGruppe.children.length - 1];

      this.muenzGruppe.remove(halter);
    }

    muenzen.forEach((feld, i) => {
      const halter = this.muenzGruppe.children[i];

      halter.position.copy(
        this.position(feld, 0.5 + Math.sin(zeitSek * 3 + i) * 0.08)
      );

      halter.rotation.y = zeitSek * 2 + i;
    });
  }

  zeichne(): void {
    this.renderer.render(this.szene, this.kamera);
  }

  private anpassen(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;

    if (w === 0 || h === 0) return;

    this.renderer.setSize(w, h);

    this.kamera.aspect = w / h;

    const halbeSicht = Math.tan(THREE.MathUtils.degToRad(this.kamera.fov / 2));

    const noetig = Math.max(this.hoehe, this.breite / this.kamera.aspect);

    const abstand = noetig > 0 ? (noetig / 2 / halbeSicht) * 1.25 : 10;

    this.kamera.position.set(0, abstand * 0.9, abstand * 0.45);

    this.kamera.lookAt(0, 0, 0);
    this.kamera.updateProjectionMatrix();
  }

  // Ressourcen freigeben
  dispose(): void {
    window.removeEventListener('resize', this.resizeHandler);

    this.renderer.dispose();

    this.teilGeometrie.dispose();
    this.mauerGeometrie.dispose();
    this.muenzGeometrie.dispose();

    this.kopfMaterial.dispose();
    this.schwanzMaterial.dispose();
    this.muenzMaterial.dispose();

    this.container.removeChild(this.renderer.domElement);
  }
}
