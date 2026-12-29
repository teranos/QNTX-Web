@slow
Feature: A new node asks your name

  "i dont see wheer i would be able to put my name in"

  "you get asked for name"
  "you enter it or dont"
  "there is 1 button, 1 action per screen"
  "next one is mail"
  "and thats it"

  Scenario: I open a node that belongs to nobody, and say my name and my email
    Given a new node that belongs to nobody yet
    When I open it and press mastodon
    And mastodon says who I am
    Then I am asked "what should this node call you?"
    And there is one field and one button
    And the field is seen
    And the field is obvious
    When I click the field and type my name
    And I press continue
    Then I am asked for my email
    And there is one field and one button
    When I click the field and type my email
    And I press continue
    Then the node was told my name, and then my email
    And I am through the door

  Scenario: I say nothing
    Given a new node that belongs to nobody yet
    When I open it and press mastodon
    And mastodon says who I am
    Then I am asked "what should this node call you?"
    When I press continue
    Then I am asked for my email
    When I press continue
    Then I am through the door
