// The story behind Closet.
export default function Story() {
  return (
    <aside className="story" aria-labelledby="story-title">
      <span className="eyebrow">How Hanger started</span>
      <h2 id="story-title">An aunt with an idea. A nephew who could build it.</h2>
      <p>
        It started the way most good ideas do: with an aunt standing in front of a full closet, convinced she had
        nothing to wear. She knew exactly what she wanted. Snap your clothes once, then just say where you’re headed
        and have the outfit figured out for you.
      </p>
      <p>
        Her nephew took that idea and put the pieces together. The camera that sorts every item, the stylist that
        looks up the restaurant before you get there, the closet that follows you from phone to laptop.
      </p>
      <p className="signoff">One good idea, one late-night build, and a closet that finally makes sense.</p>
      <p className="hint small">
        Hanger is open source.{' '}
        <a href="https://github.com/Dylandersen06/closet-outfits" target="_blank" rel="noopener noreferrer">See the code</a>.
      </p>
    </aside>
  );
}
