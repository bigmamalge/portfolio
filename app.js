(() => {
    const racine = document.documentElement;
    const barre = document.querySelector('.barre');
    const progression = document.querySelector('.barre-progression span');
    const boutonVue = document.getElementById('bouton-vue');
    const liensNav = [...document.querySelectorAll('.barre-liens a')];
    const cards = [...document.querySelectorAll('.world .card')];
    const mouvementReduit = window.matchMedia('(prefers-reduced-motion: reduce)');

    const nombre = valeur => parseFloat(valeur) || 0;
    const borner = (valeur, min, max) => Math.min(max, Math.max(min, valeur));
    const gsapDispo = () => typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
    const positionDe = element => ({
        x: nombre(element.dataset.x),
        y: nombre(element.dataset.y),
        z: nombre(element.dataset.z),
    });

    let vue3D = null;
    let observateur = null;

    function majHauteurBarre() {
        racine.style.setProperty('--barre-h', barre.offsetHeight + 'px');
    }

    function indexCartePour(element) {
        if (!element) return 0;
        const index = cards.findIndex(card =>
            card === element ||
            card.contains(element) ||
            (element.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING)
        );
        return index === -1 ? cards.length - 1 : index;
    }

    const ciblesNav = liensNav.map(lien => document.getElementById(lien.getAttribute('href').slice(1)));
    const cartesNav = ciblesNav.map(indexCartePour);

    function majNav(indexCourant) {
        let actif = -1;
        cartesNav.forEach((index, i) => {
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
            vue3D.aller(indexCartePour(cible), anime);
        } else {
            cible.scrollIntoView({ behavior: anime ? 'smooth' : 'auto', block: 'start' });
        }
    }

    function indexClassique() {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        if (max > 0 && window.scrollY >= max - 4) return cards.length - 1;
        const ligne = window.innerHeight * 0.4;
        let courant = 0;
        cards.forEach((card, i) => {
            if (card.getBoundingClientRect().top <= ligne) courant = i;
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

        cards.forEach(card => {
            if (card.getBoundingClientRect().top > window.innerHeight) {
                card.classList.add('cache');
                observateur.observe(card);
            }
        });
    }

    function arreterClassique() {
        if (observateur) observateur.disconnect();
        observateur = null;
        cards.forEach(card => card.classList.remove('cache'));
    }

    function relierElements(ligne, depart, arrivee) {
        const dx = arrivee.x - depart.x;
        const dy = arrivee.y - depart.y;
        const dz = arrivee.z - depart.z;

        const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);

        let axisY = -dz;
        let axisZ = dy;
        const axisLength = Math.sqrt(axisY * axisY + axisZ * axisZ);

        let angle;
        if (axisLength === 0) {
            axisY = 1;
            axisZ = 0;
            angle = dx < 0 ? 180 : 0;
        } else {
            axisY = axisY / axisLength;
            axisZ = axisZ / axisLength;
            angle = Math.acos(dx / distance) * (180 / Math.PI);
        }

        ligne.style.width = distance + 'px';
        ligne.style.transform = `translate3d(${depart.x}px, ${depart.y}px, ${depart.z}px) rotate3d(0, ${axisY}, ${axisZ}, ${angle}deg)`;
    }

    function opaciteSelon(distance) {
        if (distance < -7000 || distance > 500) return 0;
        if (distance < -2600) return (distance + 7000) / 4400;
        if (distance <= 60) return 1;
        return 1 - (distance - 60) / 440;
    }

    function creerVue3D() {
        const { gsap, ScrollTrigger } = window;
        gsap.registerPlugin(ScrollTrigger);

        const world = document.querySelector('.world');
        const camera = document.querySelector('.camera');
        const decors = [...world.querySelectorAll('.decor')];
        const perspective = parseFloat(getComputedStyle(document.querySelector('.scene')).perspective) || 800;
        const profondeurs = cards.map(card => nombre(card.dataset.z));

        const carteDevant = z => {
            const devant = profondeurs.filter(profondeur => profondeur >= z);
            return devant.length ? Math.min(...devant) : profondeurs[0];
        };

        gsap.set(cards, {
            x: (index, element) => nombre(element.dataset.x),
            y: (index, element) => nombre(element.dataset.y),
            z: (index, element) => nombre(element.dataset.z),
            xPercent: -50,
            yPercent: -50,
        });

        gsap.set(decors, {
            x: (index, element) => nombre(element.dataset.x),
            y: (index, element) => nombre(element.dataset.y),
            z: (index, element) => nombre(element.dataset.z),
            width: (index, element) => element.dataset.width ? element.dataset.width + 'px' : 'auto',
            height: (index, element) => element.dataset.height ? element.dataset.height + 'px' : 'auto',
            xPercent: -50,
            yPercent: -50,
        });

        const objets = [
            ...cards.map(card => ({ el: card, zs: [nombre(card.dataset.z)], card: true })),
            ...decors.map(decor => ({ el: decor, zs: [nombre(decor.dataset.z)] })),
        ];

        const lignes = [];
        decors.forEach(decor => {
            const cibles = decor.dataset.connectTo;
            if (!cibles) return;
            cibles.split(',').forEach(idCible => {
                const cible = document.getElementById(idCible.trim());
                if (!cible) return;
                const ligne = document.createElement('div');
                ligne.className = 'line';
                ligne.setAttribute('aria-hidden', 'true');
                world.prepend(ligne);
                lignes.push({ el: ligne, depart: decor, arrivee: cible });
                objets.push({ el: ligne, zs: [nombre(decor.dataset.z), nombre(cible.dataset.z)] });
            });
        });

        function tracerLignes() {
            lignes.forEach(({ el, depart, arrivee }) => {
                const A = positionDe(depart);
                const B = positionDe(arrivee);
                const zCamera = carteDevant(Math.max(A.z, B.z));
                const projeter = p => {
                    const k = perspective / (perspective - (p.z - zCamera));
                    return { x: p.x * k, y: p.y * k, k };
                };
                const entre = (P, Q, s) => ({
                    x: P.x + (Q.x - P.x) * s,
                    y: P.y + (Q.y - P.y) * s,
                    z: P.z + (Q.z - P.z) * s,
                });
                const sortie = (P, Q, element) => {
                    const centre = projeter(P);
                    const demiLargeur = (element.offsetWidth / 2 + 3) * centre.k;
                    const demiHauteur = (element.offsetHeight / 2 + 3) * centre.k;
                    const ecart = s => {
                        const q = projeter(entre(P, Q, s));
                        return Math.max(Math.abs(q.x - centre.x) / demiLargeur, Math.abs(q.y - centre.y) / demiHauteur);
                    };
                    if (ecart(1) <= 1) return 1;
                    let dedans = 0;
                    let dehors = 1;
                    for (let i = 0; i < 24; i++) {
                        const milieu = (dedans + dehors) / 2;
                        if (ecart(milieu) < 1) dedans = milieu;
                        else dehors = milieu;
                    }
                    return dehors;
                };

                const sA = sortie(A, B, depart);
                const sB = sortie(B, A, arrivee);
                if (sA + sB >= 1) {
                    el.hidden = true;
                    return;
                }
                el.hidden = false;
                relierElements(el, entre(A, B, sA), entre(B, A, sB));
            });
        }

        function ajusterCartes() {
            const hauteurDispo = window.innerHeight - barre.offsetHeight - 40;
            const largeurDispo = window.innerWidth - 24;
            cards.forEach(card => {
                const echelle = Math.min(1, hauteurDispo / card.offsetHeight, largeurDispo / card.offsetWidth);
                gsap.set(card, { scale: echelle });
            });
        }

        ajusterCartes();
        tracerLignes();

        function gererVisibilite() {
            const avancementCamera = gsap.getProperty(world, 'z');
            for (const objet of objets) {
                let opacite = 1;
                objet.zs.forEach(z => {
                    opacite = Math.min(opacite, opaciteSelon(z + avancementCamera));
                });
                opacite = Math.round(opacite * 100) / 100;
                if (objet.card) {
                    const distance = objet.zs[0] + avancementCamera;
                    const cliquable = distance > -2900 && distance < 120;
                    if (cliquable !== objet.cliquable) {
                        objet.cliquable = cliquable;
                        objet.el.style.pointerEvents = cliquable ? 'auto' : 'none';
                    }
                }
                if (opacite === objet.opacite) continue;
                objet.opacite = opacite;
                objet.el.style.opacity = opacite;
                if (!objet.card) {
                    objet.el.style.visibility = opacite > 0 ? 'visible' : 'hidden';
                }
            }
        }

        const PAUSE = 1;
        const TRAJET = 1.2;
        const PAS = PAUSE + TRAJET;
        const duree = (cards.length - 1) * PAS + PAUSE / 2;
        document.body.style.height = `${(duree / PAS + 1) * 100}vh`;

        gsap.set(world, { z: -profondeurs[0] });

        const parcours = gsap.timeline({
            paused: true,
            defaults: { ease: 'power2.inOut' },
            onUpdate: gererVisibilite,
        });
        profondeurs.forEach((profondeur, i) => {
            if (i === 0) return;
            parcours.to(world, { z: -profondeur, duration: TRAJET }, (i - 1) * PAS + PAUSE / 2);
        });
        parcours.to({}, { duration: PAUSE / 2 }, (cards.length - 1) * PAS);

        const indexDepuis = avancement => borner(Math.round((avancement * duree) / PAS), 0, cards.length - 1);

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
            const avancement = (borner(index, 0, cards.length - 1) * PAS) / duree;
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
            gererVisibilite();
            majProgression(avancement);
            majNav(indexDepuis(avancement));
        }

        function surSouris(event) {
            const x = (event.clientX / window.innerWidth - 0.5) * 2;
            const y = (event.clientY / window.innerHeight - 0.5) * 2;
            gsap.to(camera, {
                rotationY: x * 10,
                rotationX: y * -10,
                ease: 'power2.out',
                duration: 1,
                overwrite: 'auto',
            });
        }

        let cibleClavier = null;
        let tempsClavier = 0;
        function surTouche(event) {
            if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
            const cible = event.target;
            if (cible.closest && cible.closest('input, textarea, select, [contenteditable]')) return;

            let sens = 0;
            if (event.key === 'PageDown' || event.key === 'ArrowRight') sens = 1;
            else if (event.key === 'PageUp' || event.key === 'ArrowLeft') sens = -1;
            else if (event.key === ' ' && !(cible.closest && cible.closest('a, button'))) sens = event.shiftKey ? -1 : 1;
            if (!sens) return;

            event.preventDefault();
            const depart = cibleClavier !== null && performance.now() - tempsClavier < 900 ? cibleClavier : indexCourant();
            cibleClavier = borner(depart + sens, 0, cards.length - 1);
            tempsClavier = performance.now();
            aller(cibleClavier, !mouvementReduit.matches);
        }

        function surFocus(event) {
            const card = event.target.closest && event.target.closest('.card');
            if (!card) return;
            try {
                if (!event.target.matches(':focus-visible')) return;
            } catch (erreur) {
            }
            const index = cards.indexOf(card);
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
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => {
                ajusterCartes();
                tracerLignes();
            });
        }

        gererVisibilite();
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

            const elements = [world, camera, ...cards, ...decors];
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
            if (index > 0) cards[index].scrollIntoView({ block: 'start' });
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

    document.addEventListener('click', event => {
        const lien = event.target.closest('a[href^="#"]');
        if (!lien) return;
        const cible = document.getElementById(lien.getAttribute('href').slice(1));
        if (!cible) return;
        event.preventDefault();
        allerA(cible, true);
        history.replaceState(null, '', lien.getAttribute('href'));
        if (!cible.hasAttribute('tabindex')) cible.setAttribute('tabindex', '-1');
        cible.focus({ preventScroll: true });
    });

    window.addEventListener('hashchange', () => {
        const cible = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (cible) allerA(cible, false);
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

    const boutonMail = document.getElementById('copier-mail');
    let minuterieMail = null;

    function copierTexte(texte) {
        if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(texte);
        }
        return new Promise((resoudre, rejeter) => {
            const zone = document.createElement('textarea');
            zone.value = texte;
            zone.setAttribute('readonly', '');
            zone.style.position = 'fixed';
            zone.style.opacity = '0';
            document.body.appendChild(zone);
            zone.select();
            const reussi = document.execCommand('copy');
            zone.remove();
            if (reussi) resoudre();
            else rejeter(new Error('copie'));
        });
    }

    boutonMail.addEventListener('click', () => {
        const adresse = boutonMail.dataset.mail;
        boutonMail.style.minWidth = boutonMail.offsetWidth + 'px';
        copierTexte(adresse)
            .then(() => {
                boutonMail.textContent = 'Adresse copiée ✓';
            })
            .catch(() => {
                boutonMail.textContent = 'Copie impossible';
            });
        clearTimeout(minuterieMail);
        minuterieMail = setTimeout(() => {
            boutonMail.textContent = adresse;
            boutonMail.style.minWidth = '';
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
        if (cible) {
            vue3D.aller(indexCartePour(cible), false);
            if (document.readyState !== 'complete') {
                window.addEventListener('load', () => {
                    if (vue3D) vue3D.aller(indexCartePour(cible), false);
                }, { once: true });
            }
        }
    } else {
        demarrerClassique();
        majEtatClassique();
    }
})();
