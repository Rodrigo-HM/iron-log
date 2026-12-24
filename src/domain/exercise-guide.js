// Cómo se hace cada ejercicio de la biblioteca: los pasos y qué comprobar.
// Textos propios. `image`: dibujos en public/exercises (los pone scripts/dibujos.mjs), de RepDB
// o, con `own`, nuestros (ids «own-», scripts/dibujos-propios.mjs). Sin uno bueno, solo texto.

import { plain } from './exercise-library';

const g = (image, steps, checks) => ({ ...(image ? { image, own: image.startsWith('own-') } : {}), steps, checks });

export const GUIDES = {
  // Pecho
  'Press banca': g('bench-press', [
    'Túmbate con los ojos debajo de la barra, las escápulas juntas y los pies firmes en el suelo.',
    'Agarra algo más ancho que los hombros y baja la barra con control hasta el pecho.',
    'Empuja hasta estirar los brazos.',
  ], ['Muñecas rectas, encima de los codos.', 'El glúteo no se despega del banco.']),
  'Press banca mancuernas': g('db-bench-press', [
    'Túmbate con las mancuernas a los lados del pecho y las escápulas juntas.',
    'Empuja hacia arriba hasta estirar los brazos.',
    'Baja con control hasta notar que el pecho se estira.',
  ], ['Las dos mancuernas suben y bajan a la vez.', 'Codos algo cerrados, no en cruz con el cuerpo.']),
  'Press banca Smith': g('smith-machine-bench-press', [
    'Coloca el banco para que la barra caiga a media altura del pecho.',
    'Junta las escápulas, gira la barra para soltarla y baja con control hasta el pecho.',
    'Empuja hasta estirar los brazos.',
  ], ['Topes de seguridad puestos justo por debajo del pecho.', 'Antebrazos verticales abajo.']),
  'Press banca máquina': g('own-machine-chest-press', [
    'Ajusta el asiento para que las asas queden a media altura del pecho.',
    'Con la espalda apoyada y las escápulas juntas, empuja hasta estirar los brazos.',
    'Vuelve con control hasta notar que el pecho se estira.',
  ], ['Los hombros no se adelantan al empujar.', 'Las placas no llegan a apoyarse entre repeticiones.']),
  'Press inclinado mancuernas': g('incline-db-press', [
    'Pon el banco a unos 30 grados y las mancuernas a los lados de la parte alta del pecho.',
    'Empuja hacia arriba hasta estirar los brazos.',
    'Baja con control hasta notar que el pecho se estira.',
  ], ['La misma inclinación todas las semanas.', 'La espalda sigue apoyada, sin arquearte para ayudar.']),
  'Press inclinado Smith': g('smith-machine-incline-bench-press', [
    'Pon el banco a unos 30 grados, colocado para que la barra caiga en la parte alta del pecho.',
    'Junta las escápulas, gira la barra para soltarla y baja con control hasta el pecho.',
    'Empuja hasta estirar los brazos.',
  ], ['El banco, en el mismo sitio y con la misma inclinación todas las semanas.', 'Antebrazos verticales abajo.']),
  'Press inclinado barra': g('incline-bench-press', [
    'Pon el banco a unos 30 grados y agarra algo más ancho que los hombros.',
    'Baja la barra con control hasta la parte alta del pecho.',
    'Empuja hasta estirar los brazos.',
  ], ['Escápulas juntas toda la serie.', 'El glúteo no se despega del banco.']),
  'Press inclinado máquina': g('own-machine-incline-press', [
    'Ajusta el asiento para que las asas queden a la altura de la parte alta del pecho.',
    'Con la espalda apoyada y las escápulas juntas, empuja hacia arriba hasta estirar los brazos.',
    'Vuelve con control hasta notar que el pecho se estira.',
  ], ['Los hombros no se adelantan ni suben hacia las orejas.', 'El mismo asiento todas las semanas.']),
  'Press declinado barra': g('decline-bench-press-barbell', [
    'Sujeta los pies en el banco y agarra algo más ancho que los hombros.',
    'Baja la barra con control hasta la parte baja del pecho.',
    'Empuja hasta estirar los brazos.',
  ], ['Pies bien sujetos antes de sacar la barra.', 'Muñecas rectas, encima de los codos.']),
  'Fondos lastrados': g('weighted-dips', [
    'Ponte el lastre y sube a las barras con los brazos estirados.',
    'Inclina un poco el tronco hacia delante y baja con control hasta que el brazo quede más o menos paralelo al suelo.',
    'Empuja hasta estirar los brazos.',
  ], ['La misma profundidad en todas las repeticiones.', 'El lastre no se balancea.']),
  'Fondos máquina': g('seated-dip-machine', [
    'Siéntate con la espalda apoyada y agarra las asas a los lados del cuerpo.',
    'Empuja hacia abajo hasta estirar los brazos.',
    'Sube con control hasta que los codos queden a la altura de los hombros o un poco antes.',
  ], ['Los hombros no suben hacia las orejas.', 'No te levantas del asiento.']),
  'Aperturas máquina': g('pec-deck', [
    'Ajusta el asiento para que las asas queden a la altura del pecho.',
    'Con los codos algo doblados y fijos, junta los brazos por delante.',
    'Vuelve con control hasta notar que el pecho se estira.',
  ], ['Los codos no se doblan más al cerrar.', 'La espalda sigue apoyada.']),
  'Aperturas mancuernas': g('db-fly', [
    'Túmbate con las mancuernas encima del pecho y los codos algo doblados.',
    'Abre los brazos con control hasta notar que el pecho se estira.',
    'Ciérralos por el mismo camino, como en un abrazo.',
  ], ['El codo mantiene el mismo ángulo: si se dobla, pasa a ser un press.', 'Bajada lenta.']),
  'Aperturas inclinadas mancuernas': g('incline-dumbbell-fly', [
    'Pon el banco a unos 30 grados y las mancuernas encima del pecho, con los codos algo doblados.',
    'Abre los brazos con control hasta notar que el pecho se estira.',
    'Ciérralos por el mismo camino.',
  ], ['El codo mantiene el mismo ángulo.', 'La espalda sigue apoyada.']),
  'Cruce de poleas': g('cable-fly', [
    'Con las poleas arriba, da un paso adelante y deja los codos algo doblados.',
    'Junta las manos por delante de la cadera.',
    'Vuelve con control hasta notar que el pecho se estira.',
  ], ['El tronco no se mueve para ayudar.', 'Los dos lados van a la vez.']),

  // Espalda
  'Dominadas': g('pull-up', [
    'Cuélgate con las palmas hacia delante, algo más ancho que los hombros.',
    'Tira llevando los codos hacia abajo hasta pasar la barbilla de la barra.',
    'Baja con control hasta estirar los brazos.',
  ], ['Sin balanceo ni impulso con las piernas.', 'Todas las repeticiones salen con los brazos estirados.']),
  'Dominadas lastradas': g('weighted-pull-up', [
    'Ponte el lastre y cuélgate con las palmas hacia delante, algo más ancho que los hombros.',
    'Tira llevando los codos hacia abajo hasta pasar la barbilla de la barra.',
    'Baja con control hasta estirar los brazos.',
  ], ['El lastre no se balancea.', 'El recorrido es el mismo en la última repetición que en la primera.']),
  'Dominadas supinas': g('chin-ups', [
    'Cuélgate con las palmas hacia ti, a la anchura de los hombros.',
    'Tira llevando los codos hacia abajo hasta pasar la barbilla de la barra.',
    'Baja con control hasta estirar los brazos.',
  ], ['Sin balanceo.', 'Todas las repeticiones salen con los brazos estirados.']),
  'Jalón al pecho en polea': g('lat-pulldown', [
    'Ajusta los rodillos sobre los muslos y agarra la barra más ancho que los hombros.',
    'Tira llevando los codos hacia abajo hasta acercar la barra a la parte alta del pecho.',
    'Sube con control hasta estirar los brazos.',
  ], ['El tronco casi no se mueve.', 'Los hombros no suben hacia las orejas al tirar.']),
  'Jalón máquina': g(null, [
    'Ajusta el asiento y los rodillos para que no te levantes al tirar.',
    'Tira de las asas llevando los codos hacia abajo.',
    'Sube con control hasta estirar los brazos.',
  ], ['El tronco casi no se mueve.', 'Tiras igual con los dos lados.']),
  'Jalón agarre cerrado': g('v-bar-lat-pulldown', [
    'Con el agarre en V, ajusta los rodillos sobre los muslos.',
    'Tira llevando los codos hacia abajo y pegados al cuerpo, hasta la parte alta del pecho.',
    'Sube con control hasta estirar los brazos.',
  ], ['El tronco casi no se mueve.', 'Arriba notas que el dorsal se estira.']),
  'Jalón agarre supino': g('reverse-grip-lat-pulldown', [
    'Agarra la barra con las palmas hacia ti, a la anchura de los hombros.',
    'Tira llevando los codos hacia abajo hasta la parte alta del pecho.',
    'Sube con control hasta estirar los brazos.',
  ], ['Muñecas rectas.', 'El tronco casi no se mueve.']),
  'Jalón unilateral polea': g('one-arm-lat-pulldown', [
    'Siéntate debajo de la polea y agarra el asa con una mano.',
    'Tira llevando el codo hacia la cadera.',
    'Sube con control hasta estirar el brazo.',
  ], ['El tronco no se inclina hacia ese lado.', 'Mismas repeticiones con los dos brazos.']),
  'Pull-over polea': g('straight-arm-pulldown', [
    'De pie frente a la polea alta, con los brazos casi estirados y el tronco algo inclinado.',
    'Lleva la barra hacia los muslos sin doblar más los codos.',
    'Vuelve con control hasta notar que el dorsal se estira.',
  ], ['Se mueve el hombro, no el codo.', 'El tronco no se balancea.']),
  'Remo barra': g('barbell-row', [
    'Inclina el tronco desde la cadera, con la espalda recta y las rodillas algo dobladas.',
    'Tira de la barra hacia el abdomen llevando los codos atrás.',
    'Baja con control hasta estirar los brazos.',
  ], ['La inclinación del tronco no cambia durante la serie.', 'Sin tirón con la cadera.']),
  'Remo sentado máquina': g('chest-supported-machine-row', [
    'Ajusta el asiento y el apoyo del pecho para llegar a las asas con los brazos estirados.',
    'Tira llevando los codos hacia atrás.',
    'Vuelve con control hasta estirar los brazos.',
  ], ['El pecho no se separa del apoyo.', 'Delante dejas que la espalda se estire.']),
  'Remo sentado máquina unilateral': g(null, [
    'Ajusta el asiento y el apoyo del pecho, y agarra un asa.',
    'Tira llevando el codo hacia atrás.',
    'Vuelve con control hasta estirar el brazo.',
  ], ['El tronco no gira al tirar.', 'Mismas repeticiones con los dos brazos.']),
  'Remo abierto máquina': g(null, [
    'Ajusta el asiento para que las asas queden a la altura del pecho y agárralas por la parte ancha.',
    'Tira con los codos separados del cuerpo, juntando las escápulas.',
    'Vuelve con control hasta estirar los brazos.',
  ], ['El pecho no se separa del apoyo.', 'Los hombros no suben hacia las orejas.']),
  'Remo vertical agarre cerrado': g('own-chest-supported-row', [
    'Ajusta el asiento y el apoyo del pecho, y agarra las asas juntas.',
    'Tira llevando los codos hacia atrás, pegados al cuerpo.',
    'Vuelve con control hasta estirar los brazos.',
  ], ['El pecho no se separa del apoyo.', 'Delante dejas que la espalda se estire.']),
  'Remo sentado polea': g('seated-cable-row', [
    'Siéntate con los pies apoyados, las rodillas algo dobladas y la espalda recta.',
    'Tira del agarre hacia el abdomen llevando los codos atrás.',
    'Vuelve con control hasta estirar los brazos.',
  ], ['El tronco no se balancea.', 'La espalda no se redondea al volver.']),
  'Remo sentado polea unilateral': g('one-arm-seated-cable-row', [
    'Siéntate con los pies apoyados y la espalda recta, y agarra el asa con una mano.',
    'Tira llevando el codo hacia la cadera.',
    'Vuelve con control hasta estirar el brazo.',
  ], ['El tronco no gira al tirar.', 'Mismas repeticiones con los dos brazos.']),
  'Remo mancuerna unilateral': g('single-arm-db-row', [
    'Apoya una mano y una rodilla en el banco, con la espalda recta.',
    'Sube la mancuerna llevando el codo hacia la cadera.',
    'Baja con control hasta estirar el brazo.',
  ], ['El tronco no gira para ayudar.', 'Mismas repeticiones con los dos brazos.']),
  'Remo pecho apoyado mancuernas': g('chest-supported-db-row', [
    'Túmbate boca abajo en un banco inclinado, con los brazos colgando.',
    'Sube las mancuernas llevando los codos hacia atrás.',
    'Baja con control hasta estirar los brazos.',
  ], ['El pecho no se separa del banco.', 'Sin tirón al empezar cada repetición.']),
  'Remo en T': g('t-bar-row', [
    'Con la barra entre las piernas, inclina el tronco desde la cadera con la espalda recta.',
    'Tira hacia el abdomen llevando los codos atrás.',
    'Baja con control hasta estirar los brazos.',
  ], ['La inclinación del tronco no cambia durante la serie.', 'Sin tirón con la cadera.']),
  'Encogimientos mancuernas': g(null, [
    'De pie, con una mancuerna en cada mano y los brazos estirados.',
    'Sube los hombros hacia las orejas y para un momento arriba.',
    'Baja con control hasta el fondo.',
  ], ['Los codos no se doblan.', 'Los hombros suben rectos, sin hacer círculos.']),
  'Peso muerto': g('deadlift', [
    'Con la barra sobre la mitad del pie, agárrala por fuera de las piernas y pon la espalda recta.',
    'Tensa el abdomen y empuja el suelo hasta quedarte de pie.',
    'Baja llevando la cadera atrás, con la barra pegada a las piernas.',
  ], ['La espalda sigue recta desde el suelo.', 'La cadera no sube antes que los hombros.']),

  // Hombro
  'Press militar': g('ohp', [
    'De pie, con la barra a la altura de las clavículas y las manos algo más anchas que los hombros.',
    'Tensa el abdomen y el glúteo y empuja por encima de la cabeza.',
    'Baja con control hasta las clavículas.',
  ], ['La espalda no se arquea al empujar.', 'Arriba, la barra queda encima de la cabeza, no delante.']),
  'Press militar mancuernas': g('seated-db-press', [
    'Sentado con la espalda apoyada y las mancuernas a la altura de los hombros.',
    'Empuja hacia arriba hasta estirar los brazos.',
    'Baja con control hasta la altura de los hombros.',
  ], ['La espalda baja no se separa del respaldo.', 'Las dos mancuernas suben a la vez.']),
  'Press Arnold': g(null, [
    'Sentado, con las mancuernas delante de los hombros y las palmas hacia ti.',
    'Empuja hacia arriba girando las palmas hasta que miren hacia delante.',
    'Baja con control deshaciendo el giro.',
  ], ['El giro es continuo, no todo al principio.', 'La espalda sigue apoyada.']),
  'Press hombro máquina': g('machine-shoulder-press', [
    'Ajusta el asiento para que las asas queden a la altura de los hombros.',
    'Con la espalda apoyada, empuja hacia arriba hasta estirar los brazos.',
    'Baja con control hasta la altura de los hombros.',
  ], ['La espalda baja no se separa del respaldo.', 'El mismo asiento todas las semanas.']),
  'Press hombro Smith': g('seated-smith-machine-shoulder-press', [
    'Coloca el banco para que la barra baje justo por delante de la cara.',
    'Baja con control hasta la altura de la barbilla o las clavículas.',
    'Empuja hasta estirar los brazos.',
  ], ['Antebrazos verticales abajo.', 'La espalda baja no se separa del respaldo.']),
  'Elevaciones laterales mancuerna': g('lateral-raise', [
    'De pie, con una mancuerna en cada mano y los codos algo doblados.',
    'Sube los brazos hacia los lados hasta la altura de los hombros.',
    'Baja con control.',
  ], ['Sin impulso con el tronco ni con las piernas.', 'Sube el codo, no la mano.']),
  'Elevaciones laterales sentado': g('seated-dumbbell-lateral-raise', [
    'Sentado en el borde del banco, con una mancuerna en cada mano y los codos algo doblados.',
    'Sube los brazos hacia los lados hasta la altura de los hombros.',
    'Baja con control.',
  ], ['El tronco no se balancea.', 'Sube el codo, no la mano.']),
  'Elevaciones laterales polea': g('cable-lateral-raise', [
    'De lado a la polea baja, agarra el asa con la mano más alejada.',
    'Sube el brazo hacia el lado hasta la altura del hombro, con el codo algo doblado.',
    'Baja con control hasta que el cable tire del brazo hacia dentro.',
  ], ['El tronco no se inclina para ayudar.', 'La polea, a la misma altura todas las semanas.']),
  'Elevaciones frontales mancuerna': g('dumbbell-front-raise', [
    'De pie, con las mancuernas delante de los muslos.',
    'Sube los brazos al frente hasta la altura de los hombros.',
    'Baja con control.',
  ], ['Sin impulso con el tronco.', 'Codos algo doblados y fijos.']),
  'Pájaros máquina': g('own-machine-reverse-fly', [
    'Siéntate de cara al respaldo, con las asas a la altura de los hombros.',
    'Abre los brazos hacia atrás con los codos algo doblados y fijos.',
    'Vuelve con control sin que las placas lleguen a apoyarse.',
  ], ['El pecho no se separa del apoyo.', 'Los hombros no suben hacia las orejas.']),
  'Pájaros mancuernas': g('dumbbell-reverse-fly', [
    'Inclina el tronco desde la cadera, con la espalda recta y los brazos colgando.',
    'Abre los brazos hacia los lados con los codos algo doblados.',
    'Baja con control.',
  ], ['El tronco no sube y baja.', 'Los hombros no suben hacia las orejas.']),
  'Pájaros polea': g('cable-reverse-fly', [
    'Con las poleas a la altura de los hombros o algo más arriba, cruza los cables.',
    'Abre los brazos hacia atrás con los codos algo doblados.',
    'Vuelve con control hasta cruzar las manos delante.',
  ], ['El tronco no se echa hacia atrás.', 'Los dos lados van a la vez.']),
  'Face pull': g('face-pull', [
    'Pon la cuerda a la altura de la cara o algo más arriba y da un paso atrás.',
    'Tira hacia la cara separando la cuerda, con los codos altos.',
    'Vuelve con control hasta estirar los brazos.',
  ], ['El tronco no se echa hacia atrás.', 'Al final, las manos quedan a los lados de la cabeza.']),

  // Bíceps
  'Curl barra': g('barbell-curl', [
    'De pie, con las palmas hacia delante a la anchura de los hombros.',
    'Sube la barra doblando los codos.',
    'Baja con control hasta estirar los brazos.',
  ], ['Los codos no se adelantan.', 'El tronco no se balancea.']),
  'Curl barra Z': g('ez-bar-curl', [
    'De pie, agarra la barra por la parte inclinada, a la anchura de los hombros.',
    'Sube la barra doblando los codos.',
    'Baja con control hasta estirar los brazos.',
  ], ['Los codos no se adelantan.', 'El tronco no se balancea.']),
  'Curl mancuernas': g('bicep-curl', [
    'De pie, con una mancuerna en cada mano y las palmas hacia delante.',
    'Sube doblando los codos.',
    'Baja con control hasta estirar los brazos.',
  ], ['Los codos no se adelantan.', 'El tronco no se balancea.']),
  'Curl polea': g('cable-curl', [
    'De pie frente a la polea baja, con la barra a la anchura de los hombros.',
    'Sube doblando los codos.',
    'Baja con control hasta estirar los brazos.',
  ], ['Los codos no se adelantan.', 'El tronco no se echa hacia atrás.']),
  'Curl inclinado alternado': g('incline-db-curl', [
    'Siéntate en un banco inclinado con los brazos colgando por detrás del cuerpo.',
    'Sube una mancuerna doblando el codo y bájala con control.',
    'Cambia de brazo.',
  ], ['El hombro no se adelanta al subir.', 'Abajo, el brazo queda estirado.']),
  'Curl inclinado mancuerna': g('incline-db-curl', [
    'Siéntate en un banco inclinado con los brazos colgando por detrás del cuerpo.',
    'Sube las mancuernas doblando los codos.',
    'Baja con control hasta estirar los brazos.',
  ], ['Los hombros no se adelantan al subir.', 'La espalda sigue apoyada.']),
  'Curl Bayesian polea': g('own-bayesian-curl', [
    'De espaldas a la polea baja, da un paso adelante y deja que el cable lleve el brazo hacia atrás.',
    'Sube doblando el codo, con el brazo por detrás del cuerpo.',
    'Baja con control hasta estirar el brazo.',
  ], ['El codo no se adelanta al subir.', 'Abajo notas que el bíceps se estira.']),
  'Curl Scott máquina': g('machine-preacher-curl', [
    'Ajusta el asiento para que la parte de atrás del brazo quede bien apoyada.',
    'Sube doblando los codos.',
    'Baja con control hasta casi estirar los brazos.',
  ], ['Los brazos no se despegan del apoyo.', 'Abajo no hay rebote.']),
  'Curl predicador máquina': g('machine-preacher-curl', [
    'Ajusta el asiento para que la parte de atrás del brazo quede bien apoyada.',
    'Sube doblando los codos.',
    'Baja con control hasta casi estirar los brazos.',
  ], ['Los brazos no se despegan del apoyo.', 'Abajo no hay rebote.']),
  'Curl predicador mancuerna': g('one-arm-dumbbell-preacher-curl', [
    'Apoya la parte de atrás del brazo en el banco, con la mancuerna en la mano.',
    'Sube doblando el codo.',
    'Baja con control hasta casi estirar el brazo.',
  ], ['El brazo no se despega del apoyo.', 'Mismas repeticiones con los dos brazos.']),
  'Curl concentrado': g('concentration-curl', [
    'Sentado, apoya el codo en la cara interna del muslo.',
    'Sube la mancuerna doblando el codo.',
    'Baja con control hasta estirar el brazo.',
  ], ['El codo no se mueve del muslo.', 'El tronco no se echa hacia atrás.']),
  'Curl martillo mancuernas': g('hammer-curl', [
    'De pie, con una mancuerna en cada mano y las palmas mirándose.',
    'Sube doblando los codos sin girar las muñecas.',
    'Baja con control hasta estirar los brazos.',
  ], ['Los codos no se adelantan.', 'El tronco no se balancea.']),
  'Curl martillo cuerda': g('cable-hammer-curl', [
    'De pie frente a la polea baja, agarra la cuerda con las palmas mirándose.',
    'Sube doblando los codos sin girar las muñecas.',
    'Baja con control hasta estirar los brazos.',
  ], ['Los codos no se adelantan.', 'El tronco no se echa hacia atrás.']),

  // Tríceps
  'Extensión tríceps V-bar': g('own-v-bar-pushdown', [
    'De pie frente a la polea alta, con los codos pegados al cuerpo y las manos a la altura del pecho.',
    'Empuja hacia abajo hasta estirar los brazos.',
    'Sube con control sin mover los codos.',
  ], ['Los codos no se separan ni se adelantan.', 'No empujas con el peso del cuerpo.']),
  'Extensión tríceps cuerda': g('tricep-pushdown', [
    'De pie frente a la polea alta, agarra la cuerda con los codos pegados al cuerpo.',
    'Empuja hacia abajo hasta estirar los brazos, separando un poco la cuerda al final.',
    'Sube con control sin mover los codos.',
  ], ['Los codos no se separan ni se adelantan.', 'No empujas con el peso del cuerpo.']),
  'Extensión tríceps unilateral': g('single-arm-tricep-pushdown', [
    'De pie frente a la polea alta, agarra con una mano y pega el codo al cuerpo.',
    'Empuja hacia abajo hasta estirar el brazo.',
    'Sube con control sin mover el codo.',
  ], ['El tronco no gira para ayudar.', 'Mismas repeticiones con los dos brazos.']),
  'Extensión tríceps por encima polea': g('cable-overhead-tricep-extension', [
    'De espaldas a la polea, da un paso adelante con la cuerda por detrás de la cabeza.',
    'Estira los codos llevando las manos hacia arriba y hacia delante.',
    'Vuelve con control hasta notar que el tríceps se estira.',
  ], ['Solo se mueven los codos, no los hombros.', 'La espalda no se arquea.']),
  'Extensión tríceps por encima mancuerna': g('seated-dumbbell-tricep-extension', [
    'Sentado, sujeta una mancuerna con las dos manos por encima de la cabeza.',
    'Baja con control por detrás de la cabeza hasta notar que el tríceps se estira.',
    'Sube hasta estirar los brazos.',
  ], ['Los codos apuntan arriba y no se abren mucho.', 'La espalda no se arquea.']),
  'Press francés': g('skull-crusher', [
    'Túmbate con la barra encima del pecho y los brazos estirados.',
    'Dobla los codos y baja la barra con control hacia la frente o algo más atrás.',
    'Sube estirando los codos.',
  ], ['Los codos no se abren.', 'El brazo no se mueve hacia delante para ayudar.']),
  'Press francés mancuerna': g('db-skull-crusher', [
    'Túmbate con las mancuernas encima del pecho, los brazos estirados y las palmas mirándose.',
    'Dobla los codos y baja con control hasta los lados de la cabeza.',
    'Sube estirando los codos.',
  ], ['Los codos no se abren.', 'El brazo no se mueve hacia delante para ayudar.']),
  'Press cerrado tríceps': g(null, [
    'Túmbate en el banco y agarra la barra a la anchura de los hombros.',
    'Baja con control hasta la parte baja del pecho, con los codos cerca del cuerpo.',
    'Empuja hasta estirar los brazos.',
  ], ['El agarre no es más estrecho que los hombros: así la muñeca va recta.', 'Los codos no se abren.']),
  'Fondos tríceps': g('dips', [
    'Sube a las barras con los brazos estirados y el tronco recto.',
    'Baja con control hasta que el brazo quede más o menos paralelo al suelo.',
    'Empuja hasta estirar los brazos.',
  ], ['Los codos van hacia atrás, no hacia fuera.', 'La misma profundidad en todas las repeticiones.']),

  // Piernas
  'Sentadilla': g('squat', [
    'Con la barra sobre la parte alta de la espalda, pon los pies a la anchura de los hombros.',
    'Tensa el abdomen y baja doblando a la vez cadera y rodillas.',
    'Sube empujando con todo el pie.',
  ], ['Las rodillas van en la dirección de los pies.', 'Los talones no se levantan.']),
  'Sentadilla Smith': g('smith-machine-squat', [
    'Con la barra sobre la parte alta de la espalda, pon los pies algo por delante de ella.',
    'Baja con control doblando cadera y rodillas.',
    'Sube empujando con todo el pie.',
  ], ['Los pies, en el mismo sitio todas las semanas.', 'Los talones no se levantan.']),
  'Sentadilla búlgara mancuernas': g('bulgarian-split-squat', [
    'Apoya el empeine de atrás en un banco y adelanta la otra pierna.',
    'Baja con control doblando la rodilla de delante.',
    'Sube empujando con el pie de delante.',
  ], ['El peso va en la pierna de delante.', 'Mismas repeticiones con las dos piernas.']),
  'Hack squat': g('hack-squat', [
    'Apoya la espalda y los hombros y pon los pies a la anchura de los hombros.',
    'Quita el seguro y baja con control todo lo que puedas sin despegar la cadera.',
    'Sube empujando con todo el pie.',
  ], ['La espalda baja no se separa del respaldo.', 'La misma profundidad y los pies en el mismo sitio todas las semanas.']),
  'Prensa': g('leg-press', [
    'Apoya bien la espalda y la cadera y pon los pies a la anchura de los hombros.',
    'Quita el seguro y baja con control todo lo que puedas sin que la cadera se levante.',
    'Empuja con todo el pie sin bloquear de golpe las rodillas.',
  ], ['La cadera no se despega del asiento.', 'Las rodillas van en la dirección de los pies.']),
  'Zancadas': g('db-lunge', [
    'De pie, con una mancuerna en cada mano, da un paso largo.',
    'Baja con control hasta acercar la rodilla de atrás al suelo.',
    'Empuja con el pie de delante para volver.',
  ], ['El talón de delante no se levanta.', 'Mismas repeticiones con las dos piernas.']),
  'Extensión cuádriceps': g('leg-extension', [
    'Ajusta el respaldo para que la rodilla quede a la altura del eje de la máquina.',
    'Estira las piernas y para un momento arriba.',
    'Baja con control.',
  ], ['La cadera no se levanta del asiento.', 'Arriba llegas a estirar las piernas.']),
  'Peso muerto rumano': g('romanian-deadlift', [
    'De pie con la barra, dobla un poco las rodillas y déjalas así.',
    'Lleva la cadera hacia atrás y baja la barra pegada a las piernas hasta notar que el femoral se estira.',
    'Sube llevando la cadera hacia delante.',
  ], ['La espalda sigue recta: si se redondea, has bajado de más.', 'La barra no se separa de las piernas.']),
  'Peso muerto rumano mancuernas': g('dumbbell-romanian-deadlift', [
    'De pie con las mancuernas, dobla un poco las rodillas y déjalas así.',
    'Lleva la cadera hacia atrás y baja las mancuernas pegadas a las piernas hasta notar que el femoral se estira.',
    'Sube llevando la cadera hacia delante.',
  ], ['La espalda sigue recta: si se redondea, has bajado de más.', 'Baja la cadera hacia atrás, no hacia el suelo.']),
  'Femoral tumbado': g('leg-curl', [
    'Túmbate con la rodilla a la altura del eje y el rodillo por encima del talón.',
    'Dobla las rodillas llevando el rodillo hacia el glúteo.',
    'Baja con control hasta casi estirar las piernas.',
  ], ['La cadera no se levanta del banco.', 'Sin tirón al empezar.']),
  'Femoral sentado': g('seated-leg-curl', [
    'Ajusta el respaldo para que la rodilla quede a la altura del eje y baja el apoyo sobre los muslos.',
    'Dobla las rodillas llevando el rodillo hacia abajo y atrás.',
    'Vuelve con control hasta casi estirar las piernas.',
  ], ['Los muslos no se levantan.', 'La espalda sigue apoyada.']),
  'Hip Thrust': g('hip-thrust', [
    'Apoya la parte alta de la espalda en el banco y la barra, con almohadilla, sobre la cadera.',
    'Sube la cadera hasta alinear hombros, cadera y rodillas.',
    'Aprieta el glúteo arriba y baja con control.',
  ], ['Arriba, las espinillas quedan verticales.', 'Sube la cadera, no se arquea la espalda.']),
  'Hip Thrust Smith': g('smith-machine-hip-thrust', [
    'Coloca el banco para que la barra, con almohadilla, caiga sobre la cadera.',
    'Sube la cadera hasta alinear hombros, cadera y rodillas.',
    'Aprieta el glúteo arriba y baja con control.',
  ], ['Arriba, las espinillas quedan verticales.', 'Sube la cadera, no se arquea la espalda.']),
  'Hip Thrust máquina': g('plate-loaded-glute-drive', [
    'Apoya la espalda en el respaldo y ajusta el cinturón o el rodillo sobre la cadera.',
    'Sube la cadera hasta alinearla con hombros y rodillas.',
    'Aprieta el glúteo arriba y baja con control.',
  ], ['Los pies, en el mismo sitio todas las semanas.', 'Sube la cadera, no se arquea la espalda.']),
  'Patada de glúteo polea': g('cable-kickback', [
    'Con la tobillera en la polea baja, agárrate a la máquina e inclina un poco el tronco.',
    'Lleva la pierna hacia atrás apretando el glúteo.',
    'Vuelve con control.',
  ], ['La espalda no se arquea para subir más.', 'Mismas repeticiones con las dos piernas.']),
  'Abductores máquina': g('hip-abduction', [
    'Siéntate con la espalda apoyada y las almohadillas por fuera de las rodillas.',
    'Abre las piernas empujando con las rodillas.',
    'Cierra con control sin que las placas lleguen a apoyarse.',
  ], ['El tronco no se balancea.', 'El mismo tope todas las semanas.']),
  'Aductor máquina': g('hip-adduction', [
    'Siéntate con la espalda apoyada y las almohadillas por dentro de las rodillas.',
    'Cierra las piernas hasta juntarlas.',
    'Abre con control hasta notar que la cara interna del muslo se estira.',
  ], ['El tronco no se balancea.', 'La misma apertura todas las semanas.']),
  'Gemelo de pie': g('standing-calf-raise', [
    'Pon la punta de los pies en el escalón y los hombros bajo las almohadillas.',
    'Baja los talones hasta notar que el gemelo se estira y para un momento.',
    'Sube todo lo que puedas.',
  ], ['Las rodillas no se doblan para ayudar.', 'Abajo no hay rebote.']),
  'Gemelo máquina': g('own-calf-press', [
    'En la prensa o en la máquina de gemelo, apoya solo la punta de los pies, con las rodillas casi estiradas.',
    'Deja que los talones cedan hasta notar que el gemelo se estira y para un momento.',
    'Empuja con la punta todo lo que puedas.',
  ], ['Las rodillas no se doblan para ayudar.', 'En la prensa, el seguro sigue puesto.']),
  'Gemelo sentado': g('seated-calf-raise', [
    'Siéntate con la punta de los pies en el escalón y las almohadillas sobre las rodillas.',
    'Baja los talones hasta notar que el gemelo se estira y para un momento.',
    'Sube todo lo que puedas.',
  ], ['Abajo no hay rebote.', 'No tiras con las manos.']),

  // Abdomen
  'Crunch polea': g('cable-crunch', [
    'De rodillas frente a la polea alta, sujeta la cuerda a los lados de la cabeza.',
    'Acerca las costillas a la cadera doblando la espalda.',
    'Vuelve con control.',
  ], ['La cadera no se mueve: se dobla la espalda.', 'No tiras con los brazos.']),
  'Crunch máquina': g('machine-seated-crunch', [
    'Siéntate con la espalda apoyada y agarra las asas.',
    'Acerca las costillas a la cadera doblando la espalda.',
    'Vuelve con control sin que las placas lleguen a apoyarse.',
  ], ['No tiras con los brazos.', 'Se dobla la espalda, no solo la cadera.']),
  'Elevaciones de rodillas colgado': g('hanging-leg-raise', [
    'Cuélgate de la barra con los brazos estirados.',
    'Sube las rodillas hacia el pecho llevando la cadera hacia delante.',
    'Baja con control.',
  ], ['Sin balanceo.', 'Al final se enrolla la cadera, no solo suben las piernas.']),
};

const BY_NAME = new Map(Object.entries(GUIDES).map(([name, guide]) => [plain(name), guide]));

/** La ficha de un ejercicio, o null si es uno propio. */
export const guideFor = (name) => BY_NAME.get(plain(name)) ?? null;
