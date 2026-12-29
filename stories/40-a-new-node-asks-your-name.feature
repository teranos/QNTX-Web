Feature: A new node asks your name

  "i dont see wheer i would be able to put my name in"

  "the part where an inputfield needs to be"
  "seen"
  "clickable"
  "fillable"
  "obvious"

  @slow
  Scenario Outline: I open a node that belongs to nobody, and give it my name
    Given a new node that belongs to nobody yet
    And a window of <wide> by <high>
    When I open it and press mastodon
    And mastodon says who I am
    Then I am asked what this node should call me
    And the field for my name is seen
    And the field for my name is obvious
    When I click the field and type my name
    And I press continue
    Then the node calls me by that name
    And I am through the door

    Examples:
      | wide | high |
      | 1440 | 900  |
      | 1316 | 672  |
      | 390  | 844  |
      | 844  | 390  |
      | 667  | 375  |
