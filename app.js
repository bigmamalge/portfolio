(() => {
    const racine = document.documentElement;
    const barre = document.querySelector('.barre');
    const progression = document.querySelector('.barre-progression span');
    const boutonVue = document.getElementById('bouton-vue');
    const liensNav = [...document.querySelectorAll('.barre-liens a')];
    const stations = [...document.querySelectorAll('.station')];
    const cartes = [...document.querySelectorAll('.card')];
    const mouvementReduit = window.matchMedia('(prefers-reduced-motion: reduce)');

    const nombre = valeur => parseFloat(valeur) || 0;
    const borner = (valeur, min, max) => Math.min(max, Math.max(min, valeur));
    const gsapDispo = () => typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';

    let vue3D = null;
    let observateur = null;

    function majHauteurBarre() {
        racine.style.setProperty('--barre-h', barre.offsetHeight + 'px');
    }

    function indexStationPour(element) {
        if (!element) return 0;
        const index = stations.findIndex(station =>
            station === element ||
            station.contains(element) ||
            (element.compareDocumentPosition(station) & Node.DOCUMENT_POSITION_FOLLOWING)
        );
        return index === -1 ? stations.length - 1 : index;
    }

    const ciblesNav = liensNav.map(lien => document.getElementById(lien.getAttribute('href').slice(1)));
    const stationsNav = ciblesNav.map(indexStationPour);

    function majNav(indexCourant) {
        let actif = -1;
        stationsNav.forEach((index, i) => {
            if (index <= indexCourant) actif = i;
        });
        liensNav.forEach((lien, i) => {
            if (i === actif) lien.setAttribute('aria-current', 'true');
            else lien.removeAttribute('aria-current');
        });
    }

    function majProgression(avancement) {
        progression.style.transform = `scaleX(${borner(avancement, 0, 1)})`;
    }

    function allerA(cible, doux) {
        const anime = doux && !mouvementReduit.matches;
        if (vue3D) {
            vue3D.aller(indexStationPour(cible), anime);
        } else {
            cible.scrollIntoView({ behavior: anime ? 'smooth' : 'auto', block: 'start' });
        }
    }

    function indexClassique() {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        if (max > 0 && window.scrollY >= max - 4) return stations.length - 1;
        const ligne = window.innerHeight * 0.4;
        let courant = 0;
        stations.forEach((station, i) => {
            if (station.getBoundingClientRect().top <= ligne) courant = i;
        });
        return courant;
    }

    function majEtatClassique() {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        majProgression(max > 0 ? window.scrollY / max : 0);
        majNav(indexClassique());
    }

    function demarrerClassique() {
        if (!('IntersectionObserver' in window) || mouvementReduit.matches) return;
        observateur = new IntersectionObserver(entrees => {
            entrees.forEach(entree => {
                if (!entree.isIntersecting) return;
                entree.target.classList.remove('cache');
                observateur.unobserve(entree.target);
            });
        }, { rootMargin: '0px 0px -8% 0px' });

        cartes.forEach(carte => {
            if (carte.getBoundingClientRect().top > window.innerHeight) {
                carte.classList.add('cache');
                observateur.observe(carte);
            }
        });
    }

    function arreterClassique() {
        if (observateur) observateur.disconnect();
        observateur = null;
        cartes.forEach(carte => carte.classList.remove('cache'));
    }

    function placerLigne(ligne, depart, arrivee) {
        const dx = arrivee.x - depart.x;
        const dy = arrivee.y - depart.y;
        const dz = arrivee.z - depart.z;
        const longueur = Math.sqrt(dx * dx + dy * dy + dz * dz);

        let axeY = -dz;
        let axeZ = dy;
        const longueurAxe = Math.sqrt(axeY * axeY + axeZ * axeZ);

        let angle;
        if (longueurAxe === 0) {
            axeY = 1;
            axeZ = 0;
            angle = dx < 0 ? 180 : 0;
        } else {
            axeY /= longueurAxe;
            axeZ /= longueurAxe;
            angle = Math.acos(dx / longueur) * (180 / Math.PI);
        }

        ligne.style.width = longueur + 'px';
        ligne.style.transform = `translate3d(${depart.x}px, ${depart.y}px, ${depart.z}px) rotate3d(0, ${axeY}, ${axeZ}, ${angle}deg)`;
    }

    function sortieRectangle(x, y, l, h) {
        const tx = x === 0 ? Infinity : l / Math.abs(x);
        const ty = y === 0 ? Infinity : h / Math.abs(y);
        return Math.min(tx, ty);
    }

    function opaciteSelon(distance) {
        if (distance < -2800 || distance > 500) return 0;
        if (distance < -1300) return (distance + 2800) / 1500;
        if (distance <= 60) return 1;
        return 1 - (distance - 60) / 440;
    }

    function creerVue3D() {
        const { gsap, ScrollTrigger } = window;
        gsap.registerPlugin(ScrollTrigger);

        const world = document.querySelector('.world');
        const camera = document.querySelector('.camera');
        const groupes = [...document.querySelectorAll('.groupe')];
        const points = groupes.map(groupe => ({
            x: nombre(groupe.dataset.x),
            y: nombre(groupe.dataset.y),
            z: nombre(groupe.dataset.z),
        }));
        const objets = [];
        const lignes = [];

        groupes.forEach((groupe, i) => {
            const point = points[i];
            gsap.set(groupe, { x: point.x, y: point.y, z: point.z });

            const carte = groupe.querySelector('.card');
            gsap.set(carte, { xPercent: -50, yPercent: -50, x: 0, y: 0, z: 0 });
            objets.push({ el: carte, z: point.z, carte: true });

            groupe.querySelectorAll('.decor').forEach(decor => {
                const position = {
                    x: nombre(decor.dataset.x),
                    y: nombre(decor.dataset.y),
                    z: nombre(decor.dataset.z),
                };
                gsap.set(decor, { xPercent: -50, yPercent: -50, x: position.x, y: position.y, z: position.z });
                objets.push({ el: decor, z: point.z + position.z });

                const ligne = document.createElement('div');
                ligne.className = 'ligne';
                ligne.setAttribute('aria-hidden', 'true');
                groupe.prepend(ligne);
                lignes.push({ el: ligne, carte, decor, position });
                objets.push({ el: ligne, z: point.z });
            });
        });

        const perspective = parseFloat(getComputedStyle(document.querySelector('.scene')).perspective) || 800;
        const projeter = p => {
            const k = perspective / (perspective - p.z);
            return { x: p.x * k, y: p.y * k };
        };

        function tracerLignes() {
            lignes.forEach(({ el, carte, decor, position }) => {
                const echelle = gsap.getProperty(carte, 'scaleX');
                const t = sortieRectangle(position.x, position.y, (carte.offsetWidth * echelle) / 2, (carte.offsetHeight * echelle) / 2);
                const bord = { x: position.x * t, y: position.y * t, z: 0 };
                const vers = { x: bord.x - position.x, y: bord.y - position.y, z: bord.z - position.z };
                const pointA = s => ({
                    x: position.x + vers.x * s,
                    y: position.y + vers.y * s,
                    z: position.z + vers.z * s,
                });

                const centre = projeter(position);
                const k = perspective / (perspective - position.z);
                const demiLargeur = (decor.offsetWidth / 2 + 3) * k;
                const demiHauteur = (decor.offsetHeight / 2 + 3) * k;
                const ecart = s => {
                    const q = projeter(pointA(s));
                    return Math.max(Math.abs(q.x - centre.x) / demiLargeur, Math.abs(q.y - centre.y) / demiHauteur);
                };

                if (t >= 1 || ecart(1) <= 1) {
                    el.hidden = true;
                    return;
                }

                let dedans = 0;
                let dehors = 1;
                for (let i = 0; i < 24; i++) {
                    const milieu = (dedans + dehors) / 2;
                    if (ecart(milieu) < 1) dedans = milieu;
                    else dehors = milieu;
                }

                el.hidden = false;
                placerLigne(el, pointA(dehors), bord);
            });
        }

        function ajusterCartes() {
            const hauteurDispo = window.innerHeight - barre.offsetHeight - 40;
            const largeurDispo = window.innerWidth - 24;
            groupes.forEach(groupe => {
                const carte = groupe.querySelector('.card');
                const echelle = Math.min(1, hauteurDispo / carte.offsetHeight, largeurDispo / carte.offsetWidth);
                gsap.set(carte, { scale: echelle });
            });
            tracerLignes();
        }
        ajusterCartes();

        function rendu() {
            const cameraZ = gsap.getProperty(world, 'z');
            for (const objet of objets) {
                const opacite = Math.round(opaciteSelon(objet.z + cameraZ) * 100) / 100;
                if (opacite === objet.opacite) continue;
                objet.opacite = opacite;
                objet.el.style.opacity = opacite;
                if (objet.carte) {
                    objet.el.style.pointerEvents = opacite > 0.6 ? 'auto' : 'none';
                } else {
                    objet.el.style.visibility = opacite > 0 ? 'visible' : 'hidden';
                }
            }
        }

        const PAUSE = 1;
        const TRAJET = 1.2;
        const PAS = PAUSE + TRAJET;
        const duree = (points.length - 1) * PAS + PAUSE / 2;
        document.body.style.height = `${(duree / PAS + 1) * 100}vh`;

        gsap.set(world, { x: -points[0].x, y: -points[0].y, z: -points[0].z });

        const parcours = gsap.timeline({
            paused: true,
            defaults: { ease: 'power2.inOut' },
            onUpdate: rendu,
        });
        points.forEach((point, i) => {
            if (i === 0) return;
            parcours.to(world, { x: -point.x, y: -point.y, z: -point.z, duration: TRAJET }, (i - 1) * PAS + PAUSE / 2);
        });
        parcours.to({}, { duration: PAUSE / 2 }, (points.length - 1) * PAS);

        const indexDepuis = avancement => borner(Math.round((avancement * duree) / PAS), 0, stations.length - 1);

        const declencheur = ScrollTrigger.create({
            trigger: document.body,
            start: 'top top',
            end: 'bottom bottom',
            animation: parcours,
            scrub: 1,
            onUpdate: self => {
                majProgression(self.progress);
                majNav(indexDepuis(self.progress));
            },
        });

        const indexCourant = () => indexDepuis(declencheur.progress);

        function aller(index, doux) {
            const avancement = (borner(index, 0, stations.length - 1) * PAS) / duree;
            const haut = declencheur.start + avancement * (declencheur.end - declencheur.start);
            if (doux) {
                window.scrollTo({ top: haut, behavior: 'smooth' });
                return;
            }
            window.scrollTo(0, haut);
            ScrollTrigger.update();
            const lissage = declencheur.getTween && declencheur.getTween();
            if (lissage) lissage.progress(1);
            parcours.progress(avancement);
            rendu();
            majProgression(avancement);
            majNav(indexDepuis(avancement));
        }

        function surSouris(evenement) {
            const x = (evenement.clientX / window.innerWidth - 0.5) * 2;
            const y = (evenement.clientY / window.innerHeight - 0.5) * 2;
            gsap.to(camera, {
                rotationY: x * 6,
                rotationX: y * -5,
                ease: 'power2.out',
                duration: 1,
                overwrite: 'auto',
            });
        }

        let cibleClavier = null;
        let tempsClavier = 0;
        function surTouche(evenement) {
            if (evenement.defaultPrevented || evenement.altKey || evenement.ctrlKey || evenement.metaKey) return;
            const cible = evenement.target;
            if (cible.closest && cible.closest('input, textarea, select, [contenteditable]')) return;

            let sens = 0;
            if (evenement.key === 'PageDown' || evenement.key === 'ArrowRight') sens = 1;
            else if (evenement.key === 'PageUp' || evenement.key === 'ArrowLeft') sens = -1;
            else if (evenement.key === ' ' && !(cible.closest && cible.closest('a, button'))) sens = evenement.shiftKey ? -1 : 1;
            if (!sens) return;

            evenement.preventDefault();
            const depart = cibleClavier !== null && performance.now() - tempsClavier < 900 ? cibleClavier : indexCourant();
            cibleClavier = borner(depart + sens, 0, stations.length - 1);
            tempsClavier = performance.now();
            aller(cibleClavier, !mouvementReduit.matches);
        }

        function surFocus(evenement) {
            const station = evenement.target.closest && evenement.target.closest('.station');
            if (!station) return;
            const index = stations.indexOf(station);
            if (index !== -1 && index !== indexCourant()) aller(index, !mouvementReduit.matches);
        }

        function surRedimension() {
            majHauteurBarre();
            ajusterCartes();
        }

        window.addEventListener('mousemove', surSouris);
        window.addEventListener('keydown', surTouche);
        window.addEventListener('resize', surRedimension);
        document.addEventListener('focusin', surFocus);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajusterCartes);

        rendu();
        majProgression(declencheur.progress);
        majNav(indexCourant());

        function detruire() {
            window.removeEventListener('mousemove', surSouris);
            window.removeEventListener('keydown', surTouche);
            window.removeEventListener('resize', surRedimension);
            document.removeEventListener('focusin', surFocus);

            declencheur.kill();
            parcours.kill();
            gsap.killTweensOf(camera);
            lignes.forEach(ligne => ligne.el.remove());

            const elements = [world, camera, ...groupes, ...objets.map(objet => objet.el)];
            gsap.set(elements, { clearProps: 'all' });
            elements.forEach(element => element.removeAttribute('style'));
            document.body.style.height = '';
        }

        return { aller, indexCourant, detruire };
    }

    function majBouton() {
        const en3D = racine.classList.contains('mode-3d');
        boutonVue.textContent = en3D ? 'Vue classique' : 'Vue 3D';
        boutonVue.setAttribute('aria-label', en3D ? 'Passer à la vue classique' : 'Passer à la vue 3D');
    }

    function appliquerVue(mode3D) {
        const index = vue3D ? vue3D.indexCourant() : indexClassique();

        if (vue3D) {
            vue3D.detruire();
            vue3D = null;
        } else {
            arreterClassique();
        }

        racine.classList.toggle('mode-3d', mode3D);
        majBouton();

        if (mode3D) {
            vue3D = creerVue3D();
            vue3D.aller(index, false);
        } else {
            if (index > 0) stations[index].scrollIntoView({ block: 'start' });
            else window.scrollTo(0, 0);
            demarrerClassique();
            majEtatClassique();
        }
    }

    boutonVue.addEventListener('click', () => {
        const vers3D = !racine.classList.contains('mode-3d');
        try {
            localStorage.setItem('vue', vers3D ? '3d' : 'classique');
        } catch (erreur) {
        }
        appliquerVue(vers3D);
    });

    document.addEventListener('click', evenement => {
        const lien = evenement.target.closest('a[href^="#"]');
        if (!lien) return;
        const cible = document.getElementById(lien.getAttribute('href').slice(1));
        if (!cible) return;
        evenement.preventDefault();
        allerA(cible, true);
        history.replaceState(null, '', lien.getAttribute('href'));
        if (!cible.hasAttribute('tabindex')) cible.setAttribute('tabindex', '-1');
        cible.focus({ preventScroll: true });
    });

    let rafPrevu = false;
    window.addEventListener('scroll', () => {
        if (vue3D || rafPrevu) return;
        rafPrevu = true;
        requestAnimationFrame(() => {
            rafPrevu = false;
            majEtatClassique();
        });
    }, { passive: true });

    window.addEventListener('resize', () => {
        if (!vue3D) majHauteurBarre();
    });

    const boutonCopier = document.getElementById('copier-mail');
    boutonCopier.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(boutonCopier.dataset.mail);
            boutonCopier.textContent = 'Copié !';
        } catch (erreur) {
            boutonCopier.textContent = 'Copie impossible';
        }
        setTimeout(() => {
            boutonCopier.textContent = 'Copier';
        }, 2000);
    });

    majHauteurBarre();

    if (!gsapDispo()) {
        racine.classList.remove('mode-3d');
        boutonVue.hidden = true;
    }
    majBouton();

    if (racine.classList.contains('mode-3d')) {
        vue3D = creerVue3D();
        const cible = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (cible) vue3D.aller(indexStationPour(cible), false);
    } else {
        demarrerClassique();
        majEtatClassique();
    }
})();
