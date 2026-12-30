Feature: USER connects Obsidian

  Scenario: USER connects their own vault
    Given I accepted ROOT's invitation
    And I am standing in my namespace
    When I open Connectors
    And I press Obsidian
    And I sign in to my own Obsidian account
    And I press one of my vaults
    Then my notes are in my namespace, and in no one else's

  Scenario: USER binds a folder to a repository
    Given I connected my vault
    And I connected GitHub
    When I press a folder of my vault
    Then I am offered only the repositories my GitHub account reaches

  Scenario: USER sees a note being used
    Given I wrote in a note how SBVH sounds on LinkedIn
    When my agent reads it before it writes a post
    Then I see that on the note, in Obsidian
