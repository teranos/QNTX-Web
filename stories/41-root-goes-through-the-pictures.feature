Feature: ROOT goes through the pictures the node holds

  "in my mind i expect to see the actual picture"
  "On mobile it would also be nice to be able to go through them on QNTX-App"
  "So you're like swiping left and right, two circle buttons could represent the respective meanings ios already uses, with delete being a soft delete, server keeps what it has"

  Scenario: ROOT goes from one picture to the next, deletes one, and puts it back
    Given I am ROOT
    When I open the pictures of the node
    Then every picture the node holds is there
    When I press the lighthouse
    Then the lighthouse is the whole screen
    When I go to the next picture
    Then the Marigold is the whole screen
    When I press the circle that deletes
    Then the cat is the whole screen
    And the node still has the Marigold
    When I go back to the pictures
    Then the Marigold is under Deleted
    When I put the Marigold back
    Then every picture the node holds is there
